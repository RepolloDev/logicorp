"""
Generador operativo determinista con Faker y máquina de estados real.
Cada envío nace de una solicitud consolidada, respeta dirección de ruta (Importacion/Exportacion),
atraviesa viajes reales (Programado -> En Ruta -> Finalizado) con telemetría GPS por nodos,
trámites aduaneros coherentes (DIM/DEX) y recepción en bahías CFS del recinto de destino.
"""

import random
from datetime import datetime, timedelta
from decimal import Decimal

from django.core.files.base import ContentFile
from django.db import connection
from django.utils import timezone
from faker import Faker

from logicorp.middleware import contexto_auditoria
from logicorp.models import (
    Alerta,
    BahiaTransito,
    Camion,
    CanalAduana,
    Cliente,
    Conductor,
    DocumentoEnvio,
    Envio,
    EstadoCliente,
    EstadoCobroFactura,
    EstadoEnvio,
    EstadoSolicitud,
    EstadoTramiteAduana,
    EstadoViaje,
    Factura,
    GastoImprevisto,
    Geocerca,
    HitoSeguimiento,
    ModalidadCarga,
    ModuloHito,
    MovimientoAlmacen,
    OrigenHito,
    PuntoGps,
    Ruta,
    SeveridadAlerta,
    SolicitudServicio,
    TipoAlerta,
    TipoDocumentoAduana,
    TipoDocumentoEnvio,
    TipoMovimientoAlmacen,
    TipoOperacion,
    TipoZonaGeocerca,
    TramiteAduanero,
    Viaje,
)

# Mapa recinto CFS -> código de geocerca almacén
RECINTO_POR_GEOCERCA = {
    "BO-LPB-HQ": "CFS El Alto - Sede Central LogiCorp",
    "BO-ORU-HUB": "Posta Operativa y Patio Oruro",
    "BO-SRZ-SUC": "CFS Santa Cruz - Sucursal Parque Industrial",
}


def _pdf_demo(nombre_archivo: str, titulo: str) -> ContentFile:
    """Genera un PDF mínimo válido en almacenamiento para adjuntos del seed."""
    texto = titulo.replace("(", "[").replace(")", "]").encode("latin-1", "ignore").decode("latin-1")
    stream = f"BT /F1 12 Tf 48 720 Td ({texto}) Tj ET"
    contenido = (
        "%PDF-1.4\n"
        "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n"
        "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n"
        "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] "
        "/Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >> endobj\n"
        "4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n"
        f"5 0 obj << /Length {len(stream)} >> stream\n{stream}\nendstream endobj\n"
        "xref\n0 6\n"
        "0000000000 65535 f \n"
        "0000000009 00000 n \n"
        "0000000058 00000 n \n"
        "0000000115 00000 n \n"
        "0000000241 00000 n \n"
        "0000000311 00000 n \n"
        "trailer << /Size 6 /Root 1 0 R >>\n"
        "startxref\n410\n%%EOF\n"
    ).encode("latin-1")
    return ContentFile(contenido, name=nombre_archivo)


class GeneradorOperaciones:
    def __init__(self, cat: dict, *, seed: int = 2026) -> None:
        self.cat = cat
        self.fake = Faker("es_ES")
        self.fake.seed_instance(seed + 101)
        self.rng = random.Random(seed + 101)
        self.ahora = timezone.now()

        self.rutas: dict[str, Ruta] = cat["rutas"]
        self.ruta_nodos: dict[str, list[Geocerca]] = cat["ruta_nodos"]
        self.clientes: dict[str, Cliente] = cat["clientes"]
        self.usuarios = cat["usuarios"]
        self.camiones: list[Camion] = cat["camiones"]
        self.conductores: list[Conductor] = cat["conductores"]
        self.bahias: dict[str, BahiaTransito] = cat["bahias"]

        self.admin = self.usuarios["admin"]
        self.operador = self.usuarios["operador"]
        self.almacen = self.usuarios["almacen"]
        self.cli_andina_usr = self.usuarios["cliente_andina"]

        self.solicitudes: list[SolicitudServicio] = []
        self.envios: list[Envio] = []
        self.viajes: list[Viaje] = []

        self._crt_seq = self.rng.randint(300, 499)
        self._mic_seq = self.rng.randint(100, 299)
        self._camion_idx = 0
        self._conductor_idx = 0

    def _tipo_operacion_ruta(self, ruta_codigo: str) -> str:
        primer_nodo = self.ruta_nodos[ruta_codigo][0].codigo
        return TipoOperacion.IMPORTACION if primer_nodo.startswith("CL-") else TipoOperacion.EXPORTACION

    def _siguiente_crt(self) -> str:
        self._crt_seq += 1
        return f"CRT-BO-{self._crt_seq:04d}"

    def _siguiente_mic(self) -> str:
        self._mic_seq += 1
        return f"MIC-{self.ahora.year}-{self._mic_seq:03d}"

    def _calcular_tarifas(self, ruta: Ruta, modalidad: str) -> tuple[Decimal, Decimal]:
        factor = Decimal("1.00") if modalidad == ModalidadCarga.FCL else Decimal(str(round(self.rng.uniform(0.55, 0.78), 2)))
        ppi = (ruta.tarifa_base_usd * factor).quantize(Decimal("0.01"))
        margen = Decimal(str(round(self.rng.uniform(0.66, 0.76), 2)))
        pi = (ppi * margen).quantize(Decimal("0.01"))
        return ppi, pi

    def _generar_carga(self, modalidad: str, max_peso: Decimal = Decimal("22000")) -> tuple[Decimal, int]:
        if modalidad == ModalidadCarga.FCL:
            peso = Decimal(str(self.rng.randrange(15000, min(int(max_peso), 22000), 200)))
            bultos = self.rng.randint(18, 32)
        else:
            peso = Decimal(str(self.rng.randrange(5000, min(int(max_peso), 11000), 200)))
            bultos = self.rng.randint(8, 18)
        return peso.quantize(Decimal("0.01")), bultos

    def _tomar_camion_disponible(self, peso_requerido: Decimal) -> Camion:
        for _ in range(len(self.camiones)):
            cam = self.camiones[self._camion_idx % len(self.camiones)]
            self._camion_idx += 1
            cam.refresh_from_db()
            if cam.estado == "Disponible" and cam.capacidad_kg >= peso_requerido:
                return cam
        raise RuntimeError(f"Sin camión disponible para {peso_requerido} kg.")

    def _tomar_conductor(self) -> Conductor:
        # Elige un conductor sin viaje En Ruta activo
        activos = set(
            Viaje.objects.filter(estado=EstadoViaje.EN_RUTA).values_list("conductor_id", flat=True)
        )
        for _ in range(len(self.conductores)):
            cond = self.conductores[self._conductor_idx % len(self.conductores)]
            self._conductor_idx += 1
            if cond.id_conductor not in activos:
                return cond
        raise RuntimeError("Sin conductor disponible.")

    def _consolidar_envio(
        self,
        *,
        cliente: Cliente,
        ruta_codigo: str,
        modalidad: str,
        fecha_creacion: datetime,
        max_peso: Decimal = Decimal("21000"),
    ) -> tuple[SolicitudServicio, Envio, Factura]:
        ruta = self.rutas[ruta_codigo]
        tipo_op = self._tipo_operacion_ruta(ruta_codigo)
        peso_kg, bultos = self._generar_carga(modalidad, max_peso=max_peso)
        ppi, pi = self._calcular_tarifas(ruta, modalidad)

        sol = SolicitudServicio.objects.create(
            cliente=cliente,
            ruta=ruta,
            creado_por=self.operador,
            tipo_operacion=tipo_op,
            modalidad=modalidad,
            peso_kg=peso_kg,
            cantidad_bultos=bultos,
            ppi_usd=ppi,
            pi_usd=pi,
            notas_acuerdo=self.fake.sentence(nb_words=10),
            estado=EstadoSolicitud.CONSOLIDADA,
            fecha_creacion=fecha_creacion - timedelta(hours=3),
        )
        sol.refresh_from_db()
        self.solicitudes.append(sol)

        envio = Envio.objects.create(
            cliente=cliente,
            solicitud=sol,
            ruta=ruta,
            tipo_operacion=tipo_op,
            modalidad=modalidad,
            peso_kg=peso_kg,
            cantidad_bultos=bultos,
            fecha_creacion=fecha_creacion,
        )
        envio.refresh_from_db()
        self.envios.append(envio)

        factura = Factura.objects.create(
            envio=envio,
            precio_acordado_usd=ppi,
            costo_interno_base_usd=pi,
            estado_cobro=EstadoCobroFactura.PRELIMINAR,
        )
        DocumentoEnvio.objects.create(
            envio=envio,
            subido_por=self.operador,
            tipo=TipoDocumentoEnvio.CONTRATO,
            nombre_archivo=f"Contrato_{envio.codigo_seguimiento}.pdf",
            ruta_archivo=_pdf_demo(
                f"contrato_{envio.id_envio}.pdf",
                f"LogiCorp - Contrato de Transporte {envio.codigo_seguimiento}",
            ),
            visible_cliente=True,
        )
        HitoSeguimiento.objects.create(
            envio=envio,
            usuario=self.operador,
            modulo=ModuloHito.COMERCIAL,
            origen_hito=OrigenHito.AUTOMATICO,
            descripcion=f"Envío consolidado desde solicitud {sol.codigo}.",
            visible_cliente=True,
            fecha_hora=fecha_creacion,
        )
        return sol, envio, factura

    def _iniciar_viaje(
        self,
        *,
        ruta_codigo: str,
        modalidad: str,
        envios_lote: list[Envio],
        fecha_salida: datetime,
    ) -> Viaje:
        peso_total = sum((e.peso_kg for e in envios_lote), Decimal("0"))
        camion = self._tomar_camion_disponible(peso_total)
        conductor = self._tomar_conductor()

        viaje = Viaje.objects.create(
            ruta=self.rutas[ruta_codigo],
            camion=camion,
            conductor=conductor,
            modalidad=modalidad,
            nro_crt=self._siguiente_crt(),
            nro_mic_dta=self._siguiente_mic(),
            fecha_salida=fecha_salida,
            estado=EstadoViaje.PROGRAMADO,
        )
        viaje.refresh_from_db()
        for env in envios_lote:
            env.viaje = viaje
            env.save(update_fields=["viaje"])

        viaje.estado = EstadoViaje.EN_RUTA
        viaje.save(update_fields=["estado"])
        self.viajes.append(viaje)
        return viaje

    def _recorrer_nodos_gps(
        self,
        viaje: Viaje,
        nodos: list[Geocerca],
        *,
        inicio: datetime,
        paso_horas: float = 3.5,
    ) -> datetime:
        """Registra telemetría progresiva por los nodos de la ruta (saltando el nodo origen ya creado por trigger)."""
        t = inicio
        for nodo in nodos[1:]:
            t = t + timedelta(hours=paso_horas)
            vel = Decimal(str(self.rng.randint(25, 62))) if nodo.tipo_zona != TipoZonaGeocerca.ALMACEN else Decimal("12.00")
            PuntoGps.objects.create(
                viaje=viaje,
                latitud=nodo.latitud_centro,
                longitud=nodo.longitud_centro,
                velocidad_kmh=vel,
                marca_tiempo=t,
            )
        return t

    def _completar_viaje_con_levante(
        self,
        *,
        cliente: Cliente,
        ruta_codigo: str,
        modalidad: str,
        dias_atras: int,
    ) -> tuple[Envio, Factura, Viaje, datetime]:
        """Ejecuta el ciclo completo hasta viaje Finalizado + levante aduanero Liberado."""
        t_creacion = self.ahora - timedelta(days=dias_atras + 2)
        _, env, fac = self._consolidar_envio(
            cliente=cliente,
            ruta_codigo=ruta_codigo,
            modalidad=modalidad,
            fecha_creacion=t_creacion,
        )
        t_salida = self.ahora - timedelta(days=dias_atras + 1, hours=12)
        viaje = self._iniciar_viaje(
            ruta_codigo=ruta_codigo,
            modalidad=modalidad,
            envios_lote=[env],
            fecha_salida=t_salida,
        )
        nodos = self.ruta_nodos[ruta_codigo]
        t_arribo = self._recorrer_nodos_gps(viaje, nodos, inicio=t_salida, paso_horas=3.0)

        tramite = TramiteAduanero.objects.get(envio=env)
        tramite.canal = CanalAduana.VERDE
        tramite.estado = EstadoTramiteAduana.LIBERADO
        tramite.ruta_archivo = _pdf_demo(
            f"levante_{tramite.nro_documento.lower()}.pdf",
            f"LogiCorp - Levante Aduanero {tramite.nro_documento}",
        )
        tramite.observaciones = self.fake.sentence(nb_words=8)
        tramite.save()

        viaje.estado = EstadoViaje.FINALIZADO
        viaje.save(update_fields=["estado"])
        env.refresh_from_db()
        return env, fac, viaje, t_arribo

    def ejecutar(self) -> dict[str, list]:
        cli_andina = self.clientes["andina"]
        cli_ferreind = self.clientes["ferreind"]
        # Clientes generados para operaciones activas (gen_1..gen_6)
        # Reservamos gen_7, gen_8 para Pausado y gen_9 para Baja (sin solicitudes consolidadas)
        activos_gen = [self.clientes[f"gen_{i}"] for i in range(1, 7)]
        pausados = [self.clientes["gen_7"], self.clientes["gen_8"]]
        cliente_baja = self.clientes["gen_9"]

        # ------------------------------------------------------------------
        # 1. Solicitudes no consolidadas (Abierta, Cotizada, Rechazada)
        # ------------------------------------------------------------------
        with contexto_auditoria(self.cli_andina_usr.id_usuario, "Solicitud inicial desde Portal Cliente"):
            ruta_sol1 = self.rutas["R-ARI-LPB"]
            peso, bultos = self._generar_carga(ModalidadCarga.FCL)
            ppi, pi = self._calcular_tarifas(ruta_sol1, ModalidadCarga.FCL)
            sol_abierta = SolicitudServicio.objects.create(
                cliente=cli_andina,
                ruta=ruta_sol1,
                creado_por=self.cli_andina_usr,
                tipo_operacion=TipoOperacion.IMPORTACION,
                modalidad=ModalidadCarga.FCL,
                peso_kg=peso,
                cantidad_bultos=bultos,
                ppi_usd=ppi,
                pi_usd=pi,
                notas_acuerdo=self.fake.sentence(nb_words=10),
                estado=EstadoSolicitud.ABIERTA,
                fecha_creacion=self.ahora - timedelta(days=1, hours=6),
            )
            sol_abierta.refresh_from_db()
            self.solicitudes.append(sol_abierta)

        with contexto_auditoria(self.operador.id_usuario, "Gestión comercial de solicitudes"):
            # Cotizada para cliente activo (lista para consolidar)
            ruta_cot = self.rutas["R-LPB-ARI"]
            peso, bultos = self._generar_carga(ModalidadCarga.FCL)
            ppi, pi = self._calcular_tarifas(ruta_cot, ModalidadCarga.FCL)
            sol_cot_activa = SolicitudServicio.objects.create(
                cliente=activos_gen[0],
                ruta=ruta_cot,
                creado_por=self.operador,
                tipo_operacion=TipoOperacion.EXPORTACION,
                modalidad=ModalidadCarga.FCL,
                peso_kg=peso,
                cantidad_bultos=bultos,
                ppi_usd=ppi,
                pi_usd=pi,
                notas_acuerdo=self.fake.sentence(nb_words=10),
                estado=EstadoSolicitud.COTIZADA,
                fecha_creacion=self.ahora - timedelta(hours=20),
            )
            sol_cot_activa.refresh_from_db()
            self.solicitudes.append(sol_cot_activa)

            # Cotizada para cliente que luego pasará a Pausado (bloqueo comercial en UI)
            ruta_paus = self.rutas["R-IQQ-ORU"]
            peso, bultos = self._generar_carga(ModalidadCarga.LCL)
            ppi, pi = self._calcular_tarifas(ruta_paus, ModalidadCarga.LCL)
            sol_cot_paus = SolicitudServicio.objects.create(
                cliente=pausados[0],
                ruta=ruta_paus,
                creado_por=self.operador,
                tipo_operacion=TipoOperacion.IMPORTACION,
                modalidad=ModalidadCarga.LCL,
                peso_kg=peso,
                cantidad_bultos=bultos,
                ppi_usd=ppi,
                pi_usd=pi,
                notas_acuerdo=self.fake.sentence(nb_words=9),
                estado=EstadoSolicitud.COTIZADA,
                fecha_creacion=self.ahora - timedelta(days=2),
            )
            sol_cot_paus.refresh_from_db()
            self.solicitudes.append(sol_cot_paus)

            # Rechazada
            ruta_rech = self.rutas["R-SRZ-ARI"]
            peso, bultos = self._generar_carga(ModalidadCarga.FCL)
            ppi, pi = self._calcular_tarifas(ruta_rech, ModalidadCarga.FCL)
            sol_rech = SolicitudServicio.objects.create(
                cliente=activos_gen[1],
                ruta=ruta_rech,
                creado_por=self.operador,
                tipo_operacion=TipoOperacion.EXPORTACION,
                modalidad=ModalidadCarga.FCL,
                peso_kg=peso,
                cantidad_bultos=bultos,
                ppi_usd=ppi,
                pi_usd=pi,
                notas_acuerdo=self.fake.sentence(nb_words=8),
                motivo_rechazo="Carga fuera del alcance operativo de furgón seco paletizado.",
                estado=EstadoSolicitud.RECHAZADA,
                fecha_creacion=self.ahora - timedelta(days=3),
            )
            sol_rech.refresh_from_db()
            self.solicitudes.append(sol_rech)

        # ------------------------------------------------------------------
        # 2. Viajes Finalizados (cronológicamente anteriores -> liberan flota)
        # ------------------------------------------------------------------
        with contexto_auditoria(self.operador.id_usuario, "Ciclo histórico de viajes finalizados y almacén"):
            # 2.1 EntregadoPOD + Factura Emitida (andina, R-ARI-LPB -> CFS El Alto B-01)
            env_pod_emitida, _, _, t_arr_1 = self._completar_viaje_con_levante(
                cliente=cli_andina,
                ruta_codigo="R-ARI-LPB",
                modalidad=ModalidadCarga.FCL,
                dias_atras=7,
            )
            GastoImprevisto.objects.create(
                envio=env_pod_emitida,
                registrado_por=self.operador,
                concepto="Almacenamiento portuario extra en origen",
                monto_usd=Decimal(str(self.rng.randrange(120, 260, 15))),
                es_facturable_cliente=True,
                ruta_respaldo=_pdf_demo(
                    f"respaldo_{env_pod_emitida.id_envio}.pdf",
                    f"LogiCorp - Respaldo Gasto {env_pod_emitida.codigo_seguimiento}",
                ),
                fecha_hora=t_arr_1 - timedelta(days=1),
            )
            MovimientoAlmacen.objects.create(
                envio=env_pod_emitida,
                bahia=self.bahias["B-01"],
                registrado_por=self.almacen,
                tipo_movimiento=TipoMovimientoAlmacen.CHECK_IN_DESTINO,
                peso_bascula_kg=env_pod_emitida.peso_kg,
                bultos_recibidos=env_pod_emitida.cantidad_bultos,
                precinto_intacto=True,
                observaciones="Recepción conforme en báscula CFS El Alto.",
                fecha_hora=t_arr_1 + timedelta(hours=2),
            )
            MovimientoAlmacen.objects.create(
                envio=env_pod_emitida,
                bahia=self.bahias["B-01"],
                registrado_por=self.almacen,
                tipo_movimiento=TipoMovimientoAlmacen.CHECK_OUT_POD,
                receptor_entrega=f"{self.fake.name()} · CI {self.rng.randint(3000000, 8999999)} LP",
                ruta_comprobante_entrega=_pdf_demo(
                    f"pod_{env_pod_emitida.id_envio}.pdf",
                    f"LogiCorp - Comprobante POD {env_pod_emitida.codigo_seguimiento}",
                ),
                observaciones="Entrega conforme con comprobante POD firmado.",
                fecha_hora=t_arr_1 + timedelta(hours=14),
            )

            # 2.2 EntregadoPOD + Factura Pagada (ferreind, R-ARI-ORU -> Posta Oruro ORU-B01)
            env_pod_pagada, fac_pagada, vj_pagada, t_arr_2 = self._completar_viaje_con_levante(
                cliente=cli_ferreind,
                ruta_codigo="R-ARI-ORU",
                modalidad=ModalidadCarga.FCL,
                dias_atras=6,
            )
            MovimientoAlmacen.objects.create(
                envio=env_pod_pagada,
                bahia=self.bahias["ORU-B01"],
                registrado_por=self.almacen,
                tipo_movimiento=TipoMovimientoAlmacen.CHECK_IN_DESTINO,
                peso_bascula_kg=env_pod_pagada.peso_kg,
                bultos_recibidos=env_pod_pagada.cantidad_bultos,
                precinto_intacto=True,
                observaciones="Recepción conforme en Posta Oruro.",
                fecha_hora=t_arr_2 + timedelta(hours=2),
            )
            MovimientoAlmacen.objects.create(
                envio=env_pod_pagada,
                bahia=self.bahias["ORU-B01"],
                registrado_por=self.almacen,
                tipo_movimiento=TipoMovimientoAlmacen.CHECK_OUT_POD,
                receptor_entrega=f"{self.fake.name()} · CI {self.rng.randint(3000000, 8999999)} OR",
                ruta_comprobante_entrega=_pdf_demo(
                    f"pod_{env_pod_pagada.id_envio}.pdf",
                    f"LogiCorp - Comprobante POD {env_pod_pagada.codigo_seguimiento}",
                ),
                observaciones="Despacho cerrado con POD.",
                fecha_hora=t_arr_2 + timedelta(hours=10),
            )
            fac_pagada.refresh_from_db()
            fac_pagada.estado_cobro = EstadoCobroFactura.PAGADA
            fac_pagada.referencia_pago = f"TRANSF-BNB-{self.ahora.year}-{self.rng.randint(10000, 99999)}"
            fac_pagada.save(update_fields=["estado_cobro", "referencia_pago"])

            # Alerta resuelta (severidad Media) sobre este envío histórico
            nodo_adu_oru = self.cat["geocercas"]["ADU-ORU-PG"]
            Alerta.objects.create(
                envio=env_pod_pagada,
                viaje=vj_pagada,
                resuelta_por=self.operador,
                tipo_alerta=TipoAlerta.DEMORA_ADUANA,
                severidad=SeveridadAlerta.MEDIA,
                titulo="Observación documental resuelta en Aduana Oruro",
                mensaje=self.fake.sentence(nb_words=11),
                latitud=nodo_adu_oru.latitud_centro,
                longitud=nodo_adu_oru.longitud_centro,
                resuelta=True,
                motivo_resolucion="Documentación regularizada y levante emitido.",
                resuelta_en=t_arr_2 - timedelta(hours=2),
                fecha_hora=t_arr_2 - timedelta(hours=8),
            )

            # 2.3 EnAlmacen (R-ARI-LPB -> CFS El Alto B-02, listo para Check-out POD)
            env_almacen, _, _, t_arr_3 = self._completar_viaje_con_levante(
                cliente=activos_gen[0],
                ruta_codigo="R-ARI-LPB",
                modalidad=ModalidadCarga.LCL,
                dias_atras=4,
            )
            MovimientoAlmacen.objects.create(
                envio=env_almacen,
                bahia=self.bahias["B-02"],
                registrado_por=self.almacen,
                tipo_movimiento=TipoMovimientoAlmacen.CHECK_IN_DESTINO,
                peso_bascula_kg=env_almacen.peso_kg,
                bultos_recibidos=env_almacen.cantidad_bultos,
                precinto_intacto=True,
                observaciones="Carga recibida en bahía CFS El Alto.",
                fecha_hora=t_arr_3 + timedelta(hours=2),
            )

            # 2.4 Cuarentena (R-ARI-LPB -> CFS El Alto Q-01 con precinto violado)
            env_cuarentena, _, _, t_arr_4 = self._completar_viaje_con_levante(
                cliente=activos_gen[1],
                ruta_codigo="R-ARI-LPB",
                modalidad=ModalidadCarga.LCL,
                dias_atras=3,
            )
            MovimientoAlmacen.objects.create(
                envio=env_cuarentena,
                bahia=self.bahias["Q-01"],
                registrado_por=self.almacen,
                tipo_movimiento=TipoMovimientoAlmacen.CHECK_IN_DESTINO,
                peso_bascula_kg=env_cuarentena.peso_kg,
                bultos_recibidos=env_cuarentena.cantidad_bultos,
                precinto_intacto=False,
                observaciones="Precinto violado detectado en recepción CFS El Alto.",
                fecha_hora=t_arr_4 + timedelta(hours=2),
            )

            # 2.5 LiberadoAduana (R-ARI-SRZ -> finalizado, en cola de destino CFS Santa Cruz)
            self._completar_viaje_con_levante(
                cliente=activos_gen[2],
                ruta_codigo="R-ARI-SRZ",
                modalidad=ModalidadCarga.LCL,
                dias_atras=2,
            )

        # ------------------------------------------------------------------
        # 3. Viajes En Ruta activos (5 viajes consistentes con GPS y Aduana)
        # ------------------------------------------------------------------
        with contexto_auditoria(self.operador.id_usuario, "Despacho de viajes activos en ruta"):
            # 3.1 RetenidoAduana (Canal Rojo + Detención prolongada) - andina FCL R-ARI-LPB
            _, env_rojo, _ = self._consolidar_envio(
                cliente=cli_andina,
                ruta_codigo="R-ARI-LPB",
                modalidad=ModalidadCarga.FCL,
                fecha_creacion=self.ahora - timedelta(days=3),
            )
            t_sal = self.ahora - timedelta(days=2)
            vj_rojo = self._iniciar_viaje(
                ruta_codigo="R-ARI-LPB",
                modalidad=ModalidadCarga.FCL,
                envios_lote=[env_rojo],
                fecha_salida=t_sal,
            )
            nodos_lpb = self.ruta_nodos["R-ARI-LPB"]
            PuntoGps.objects.create(
                viaje=vj_rojo,
                latitud=nodos_lpb[1].latitud_centro,
                longitud=nodos_lpb[1].longitud_centro,
                velocidad_kmh=Decimal("50.00"),
                marca_tiempo=self.ahora - timedelta(hours=28),
            )
            # Dos reportes en frontera con velocidad 0 (>30 min) -> DetencionProlongada + Tramite DIM
            frontera_tqm = nodos_lpb[2]
            PuntoGps.objects.create(
                viaje=vj_rojo,
                latitud=frontera_tqm.latitud_centro,
                longitud=frontera_tqm.longitud_centro,
                velocidad_kmh=Decimal("0.00"),
                marca_tiempo=self.ahora - timedelta(hours=20),
            )
            PuntoGps.objects.create(
                viaje=vj_rojo,
                latitud=frontera_tqm.latitud_centro,
                longitud=frontera_tqm.longitud_centro,
                velocidad_kmh=Decimal("0.00"),
                marca_tiempo=self.ahora - timedelta(hours=19, minutes=10),
            )
            tramite_rojo = TramiteAduanero.objects.get(envio=env_rojo)
            tramite_rojo.canal = CanalAduana.ROJO
            tramite_rojo.estado = EstadoTramiteAduana.OBSERVADO
            tramite_rojo.observaciones = "Inspección física requerida en complejo fronterizo."
            tramite_rojo.save()

            DocumentoEnvio.objects.create(
                envio=env_rojo,
                subido_por=self.cli_andina_usr,
                tipo=TipoDocumentoEnvio.DOC_CLIENTE,
                nombre_archivo=f"PackingList_{env_rojo.codigo_seguimiento}.pdf",
                ruta_archivo=_pdf_demo(
                    f"packing_{env_rojo.id_envio}.pdf",
                    f"LogiCorp - Packing List {env_rojo.codigo_seguimiento}",
                ),
                visible_cliente=True,
            )
            GastoImprevisto.objects.create(
                envio=env_rojo,
                registrado_por=self.operador,
                concepto="Estadía por inspección física en frontera",
                monto_usd=Decimal(str(self.rng.randrange(180, 340, 20))),
                es_facturable_cliente=True,
                ruta_respaldo=_pdf_demo(
                    f"respaldo_estadia_{env_rojo.id_envio}.pdf",
                    f"LogiCorp - Respaldo Estadia {env_rojo.codigo_seguimiento}",
                ),
                fecha_hora=self.ahora - timedelta(hours=14),
            )
            GastoImprevisto.objects.create(
                envio=env_rojo,
                registrado_por=self.operador,
                concepto="Viático adicional de conductor en frontera",
                monto_usd=Decimal(str(self.rng.randrange(60, 120, 10))),
                es_facturable_cliente=False,
                fecha_hora=self.ahora - timedelta(hours=12),
            )
            HitoSeguimiento.objects.create(
                envio=env_rojo,
                usuario=self.operador,
                modulo=ModuloHito.ADUANAS,
                origen_hito=OrigenHito.MANUAL,
                descripcion="Agencia despachante coordinó apertura de unidad para aforo físico.",
                visible_cliente=True,
                fecha_hora=self.ahora - timedelta(hours=5),
            )
            HitoSeguimiento.objects.create(
                envio=env_rojo,
                usuario=self.operador,
                modulo=ModuloHito.FINANZAS,
                origen_hito=OrigenHito.MANUAL,
                descripcion="Nota interna: validar devolución de garantía de contenedor.",
                visible_cliente=False,
                fecha_hora=self.ahora - timedelta(hours=4),
            )

            # 3.2 EnTransito LCL (2 envíos consolidados en R-IQQ-ORU + desvío BloqueoVial)
            _, env_lcl_1, _ = self._consolidar_envio(
                cliente=activos_gen[3],
                ruta_codigo="R-IQQ-ORU",
                modalidad=ModalidadCarga.LCL,
                fecha_creacion=self.ahora - timedelta(days=2),
                max_peso=Decimal("9500"),
            )
            _, env_lcl_2, _ = self._consolidar_envio(
                cliente=activos_gen[4],
                ruta_codigo="R-IQQ-ORU",
                modalidad=ModalidadCarga.LCL,
                fecha_creacion=self.ahora - timedelta(days=2),
                max_peso=Decimal("9500"),
            )
            vj_lcl = self._iniciar_viaje(
                ruta_codigo="R-IQQ-ORU",
                modalidad=ModalidadCarga.LCL,
                envios_lote=[env_lcl_1, env_lcl_2],
                fecha_salida=self.ahora - timedelta(days=1, hours=6),
            )
            # Punto intermedio antes de Pisiga con desvío > 15 km para disparar BloqueoVial
            PuntoGps.objects.create(
                viaje=vj_lcl,
                latitud=Decimal("-19.650000"),
                longitud=Decimal("-69.850000"),
                velocidad_kmh=Decimal("44.00"),
                marca_tiempo=self.ahora - timedelta(minutes=20),
            )

            # 3.3 EnTransito FCL (R-ARI-SRZ) + alerta Baja preventiva
            _, env_srz, _ = self._consolidar_envio(
                cliente=activos_gen[5],
                ruta_codigo="R-ARI-SRZ",
                modalidad=ModalidadCarga.FCL,
                fecha_creacion=self.ahora - timedelta(days=2, hours=8),
            )
            vj_srz = self._iniciar_viaje(
                ruta_codigo="R-ARI-SRZ",
                modalidad=ModalidadCarga.FCL,
                envios_lote=[env_srz],
                fecha_salida=self.ahora - timedelta(days=1, hours=10),
            )
            # Punto intermedio entre Puerto Arica y Tambo Quemado (aún en tránsito)
            PuntoGps.objects.create(
                viaje=vj_srz,
                latitud=Decimal("-18.380000"),
                longitud=Decimal("-69.720000"),
                velocidad_kmh=Decimal("56.00"),
                marca_tiempo=self.ahora - timedelta(minutes=15),
            )
            Alerta.objects.create(
                envio=env_srz,
                viaje=vj_srz,
                tipo_alerta=TipoAlerta.DETENCION_PROLONGADA,
                severidad=SeveridadAlerta.BAJA,
                titulo="Parada técnica preventiva reportada",
                mensaje="Revisión preventiva de neumáticos antes de ascenso a frontera.",
                latitud=Decimal("-18.380000"),
                longitud=Decimal("-69.720000"),
                resuelta=False,
                fecha_hora=self.ahora - timedelta(minutes=25),
            )

            # 3.4 EnAduana Importacion (DIM, Pendiente, En Transito Aduanero) + doc interno OTRO
            _, env_adu_dim, _ = self._consolidar_envio(
                cliente=activos_gen[0],
                ruta_codigo="R-ARI-ORU",
                modalidad=ModalidadCarga.LCL,
                fecha_creacion=self.ahora - timedelta(days=2, hours=4),
            )
            vj_adu_dim = self._iniciar_viaje(
                ruta_codigo="R-ARI-ORU",
                modalidad=ModalidadCarga.LCL,
                envios_lote=[env_adu_dim],
                fecha_salida=self.ahora - timedelta(days=1, hours=4),
            )
            frontera_oru = self.ruta_nodos["R-ARI-ORU"][2]  # FR-TQM-CHG
            PuntoGps.objects.create(
                viaje=vj_adu_dim,
                latitud=frontera_oru.latitud_centro,
                longitud=frontera_oru.longitud_centro,
                velocidad_kmh=Decimal("18.00"),
                marca_tiempo=self.ahora - timedelta(hours=3),
            )
            DocumentoEnvio.objects.create(
                envio=env_adu_dim,
                subido_por=self.operador,
                tipo=TipoDocumentoEnvio.OTRO,
                nombre_archivo=f"HojaRuta_Interna_{env_adu_dim.codigo_seguimiento}.pdf",
                ruta_archivo=_pdf_demo(
                    f"hoja_ruta_{env_adu_dim.id_envio}.pdf",
                    f"LogiCorp - Hoja de Ruta Interna {env_adu_dim.codigo_seguimiento}",
                ),
                visible_cliente=False,
            )

            # 3.5 EnAduana Exportacion (DEX, Amarillo, En Recinto) con Check-in Origen -> Salida a Ruta
            _, env_adu_dex, _ = self._consolidar_envio(
                cliente=activos_gen[1],
                ruta_codigo="R-ORU-IQQ",
                modalidad=ModalidadCarga.FCL,
                fecha_creacion=self.ahora - timedelta(days=2, hours=2),
            )
            # Check-in Origen en Posta Oruro (origen real de R-ORU-IQQ); al iniciar viaje el trigger crea 'Salida a Ruta'
            MovimientoAlmacen.objects.create(
                envio=env_adu_dex,
                bahia=self.bahias["ORU-B01"],
                registrado_por=self.almacen,
                tipo_movimiento=TipoMovimientoAlmacen.CHECK_IN_ORIGEN,
                peso_bascula_kg=env_adu_dex.peso_kg,
                bultos_recibidos=env_adu_dex.cantidad_bultos,
                precinto_intacto=True,
                observaciones="Verificación en origen antes de despacho exportación.",
                fecha_hora=self.ahora - timedelta(days=1, hours=14),
            )
            vj_adu_dex = self._iniciar_viaje(
                ruta_codigo="R-ORU-IQQ",
                modalidad=ModalidadCarga.FCL,
                envios_lote=[env_adu_dex],
                fecha_salida=self.ahora - timedelta(days=1, hours=2),
            )
            frontera_psg = self.ruta_nodos["R-ORU-IQQ"][1]  # FR-PSG-COL
            PuntoGps.objects.create(
                viaje=vj_adu_dex,
                latitud=frontera_psg.latitud_centro,
                longitud=frontera_psg.longitud_centro,
                velocidad_kmh=Decimal("15.00"),
                marca_tiempo=self.ahora - timedelta(hours=2),
            )
            tramite_dex = TramiteAduanero.objects.get(envio=env_adu_dex)
            tramite_dex.canal = CanalAduana.AMARILLO
            tramite_dex.estado = EstadoTramiteAduana.EN_RECINTO
            tramite_dex.observaciones = "Aforo documental DEX en verificación."
            tramite_dex.save()

        # ------------------------------------------------------------------
        # 4. Pre-viaje: Registrado, VerificadoOrigen (en Viaje Programado), EnPausa, Cancelado
        # ------------------------------------------------------------------
        with contexto_auditoria(self.operador.id_usuario, "Órdenes en preparación y viajes programados"):
            # 4.1 Registrados (importación para andina + exportación)
            self._consolidar_envio(
                cliente=cli_andina,
                ruta_codigo="R-ARI-LPB",
                modalidad=ModalidadCarga.FCL,
                fecha_creacion=self.ahora - timedelta(hours=18),
            )
            self._consolidar_envio(
                cliente=activos_gen[2],
                ruta_codigo="R-LPB-ARI",
                modalidad=ModalidadCarga.FCL,
                fecha_creacion=self.ahora - timedelta(hours=8),
            )

            # 4.2 VerificadoOrigen (exportación desde CFS El Alto B-03 y B-04 -> asignados a Viaje Programado LCL)
            _, env_ver_1, _ = self._consolidar_envio(
                cliente=cli_andina,
                ruta_codigo="R-LPB-ARI",
                modalidad=ModalidadCarga.LCL,
                fecha_creacion=self.ahora - timedelta(hours=14),
                max_peso=Decimal("9500"),
            )
            MovimientoAlmacen.objects.create(
                envio=env_ver_1,
                bahia=self.bahias["B-03"],
                registrado_por=self.almacen,
                tipo_movimiento=TipoMovimientoAlmacen.CHECK_IN_ORIGEN,
                peso_bascula_kg=env_ver_1.peso_kg,
                bultos_recibidos=env_ver_1.cantidad_bultos,
                precinto_intacto=True,
                observaciones="Verificado en CFS El Alto para exportación LCL.",
                fecha_hora=self.ahora - timedelta(hours=10),
            )
            _, env_ver_2, _ = self._consolidar_envio(
                cliente=activos_gen[3],
                ruta_codigo="R-LPB-ARI",
                modalidad=ModalidadCarga.LCL,
                fecha_creacion=self.ahora - timedelta(hours=13),
                max_peso=Decimal("9500"),
            )
            MovimientoAlmacen.objects.create(
                envio=env_ver_2,
                bahia=self.bahias["B-04"],
                registrado_por=self.almacen,
                tipo_movimiento=TipoMovimientoAlmacen.CHECK_IN_ORIGEN,
                peso_bascula_kg=env_ver_2.peso_kg,
                bultos_recibidos=env_ver_2.cantidad_bultos,
                precinto_intacto=True,
                observaciones="Verificado en CFS El Alto, listo para embarque.",
                fecha_hora=self.ahora - timedelta(hours=9),
            )
            peso_prog = env_ver_1.peso_kg + env_ver_2.peso_kg
            vj_prog = Viaje.objects.create(
                ruta=self.rutas["R-LPB-ARI"],
                camion=self._tomar_camion_disponible(peso_prog),
                conductor=self._tomar_conductor(),
                modalidad=ModalidadCarga.LCL,
                nro_crt=self._siguiente_crt(),
                nro_mic_dta=self._siguiente_mic(),
                fecha_salida=self.ahora + timedelta(hours=12),
                estado=EstadoViaje.PROGRAMADO,
            )
            vj_prog.refresh_from_db()
            env_ver_1.viaje = vj_prog
            env_ver_1.save(update_fields=["viaje"])
            env_ver_2.viaje = vj_prog
            env_ver_2.save(update_fields=["viaje"])
            self.viajes.append(vj_prog)

            # 4.3 EnPausa (sin viaje asignado)
            _, env_pausa, _ = self._consolidar_envio(
                cliente=activos_gen[4],
                ruta_codigo="R-ARI-LPB",
                modalidad=ModalidadCarga.LCL,
                fecha_creacion=self.ahora - timedelta(hours=11),
            )
            env_pausa.estado = EstadoEnvio.EN_PAUSA
            env_pausa.save(update_fields=["estado"])

            # 4.4 Cancelado + Factura Anulada (sin viaje asignado)
            _, env_canc, fac_canc = self._consolidar_envio(
                cliente=activos_gen[5],
                ruta_codigo="R-ANT-ORU",
                modalidad=ModalidadCarga.FCL,
                fecha_creacion=self.ahora - timedelta(days=4),
            )
            env_canc.estado = EstadoEnvio.CANCELADO
            env_canc.save(update_fields=["estado"])
            fac_canc.estado_cobro = EstadoCobroFactura.ANULADA
            fac_canc.motivo_estado = "Orden cancelada por desistimiento comercial antes de despacho."
            fac_canc.save(update_fields=["estado_cobro", "motivo_estado"])

            # 4.5 Viaje Cancelado (con motivo obligatorio)
            vj_canc = Viaje.objects.create(
                ruta=self.rutas["R-IQQ-SRZ"],
                camion=self._tomar_camion_disponible(Decimal("20000")),
                conductor=self._tomar_conductor(),
                modalidad=ModalidadCarga.LCL,
                nro_crt=self._siguiente_crt(),
                nro_mic_dta=self._siguiente_mic(),
                fecha_salida=self.ahora - timedelta(days=3),
                estado=EstadoViaje.PROGRAMADO,
            )
            vj_canc.refresh_from_db()
            vj_canc.estado = EstadoViaje.CANCELADO
            vj_canc.motivo_cancelacion = "Reprogramado por cierre temporal de paso fronterizo."
            vj_canc.save(update_fields=["estado", "motivo_cancelacion"])
            self.viajes.append(vj_canc)

        # ------------------------------------------------------------------
        # 5. Estados comerciales post-operación (Pausado y Baja)
        # ------------------------------------------------------------------
        with contexto_auditoria(self.admin.id_usuario, "Saldo vencido pendiente de conciliación financiera."):
            for cli in pausados:
                cli.estado = EstadoCliente.PAUSADO
                cli.save(update_fields=["estado"])

        with contexto_auditoria(self.admin.id_usuario, "Cierre definitivo de operaciones comerciales."):
            cliente_baja.estado = EstadoCliente.BAJA
            cliente_baja.save(update_fields=["estado"])

        # ------------------------------------------------------------------
        # 6. Sincronizar secuencias de códigos mediante procedimiento almacenado
        # ------------------------------------------------------------------
        with connection.cursor() as cursor:
            cursor.execute("CALL sp_sincronizar_secuencias_codigos();")

        return {
            "solicitudes": self.solicitudes,
            "envios": self.envios,
            "viajes": self.viajes,
        }


def poblar_operaciones(cat: dict, *, seed: int = 2026) -> dict[str, list]:
    """Ejecuta el generador operativo determinista."""
    return GeneradorOperaciones(cat, seed=seed).ejecutar()
