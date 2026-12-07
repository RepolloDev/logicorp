"""
Carga de catálogos maestros de LogiCorp:
- 21 geocercas reales del corredor Bolivia-Chile (infraestructura geográfica)
- 10 rutas bidireccionales reales (importación y exportación) con nodos ordenados
- 11 empresas clientes (2 vinculadas a cuentas demo + 9 generadas con Faker)
- 7 usuarios demo (5 roles, contraseñas hasheadas con PBKDF2)
- 10 camiones de flota generados con Faker
- 9 conductores generados con Faker
- 7 bahías de almacén CFS (El Alto, Oruro, Santa Cruz)
"""

import random
from decimal import Decimal

from faker import Faker

from logicorp.models import (
    BahiaTransito,
    Camion,
    Cliente,
    Conductor,
    EstadoBahia,
    EstadoCamion,
    EstadoCliente,
    Geocerca,
    Ruta,
    RutaGeocerca,
    TipoVinculacion,
    TipoZonaGeocerca,
)
from seed.scripts.usuarios import CLIENTES_DEMO_USUARIOS, poblar_usuarios

GEOCERCAS_DATA = [
    ("BO-LPB-HQ", "CFS El Alto - Sede Central LogiCorp", TipoZonaGeocerca.ALMACEN, "El Alto, Bolivia", "Sede propia + Almacén (320 pallets)", "-16.544200", "-68.188600", "1500.00"),
    ("BO-ORU-HUB", "Posta Operativa y Patio Oruro", TipoZonaGeocerca.ALMACEN, "Oruro, Bolivia", "Sede propia - Posta de relevo (60 pallets)", "-17.951400", "-67.081900", "1800.00"),
    ("BO-SRZ-SUC", "CFS Santa Cruz - Sucursal Parque Industrial", TipoZonaGeocerca.ALMACEN, "Santa Cruz de la Sierra, Bolivia", "Sede propia + Almacén (200 pallets)", "-17.756400", "-63.133100", "2000.00"),
    ("CL-ARI-PRT", "Puerto de Arica (Terminal TPA / ASP-B)", TipoZonaGeocerca.PUERTO, "Arica, Chile", "Enlace portuario principal", "-18.474600", "-70.321400", "2000.00"),
    ("CL-IQQ-PRT", "Puerto de Iquique (ITI / EPI)", TipoZonaGeocerca.PUERTO, "Iquique, Chile", "Enlace portuario (FCL / LCL)", "-20.205443", "-70.159684", "1800.00"),
    ("CL-IQQ-ZOF", "Zona Franca de Iquique (ZOFRI)", TipoZonaGeocerca.ALMACEN, "Iquique, Chile", "Recinto amurallado consolidación LCL", "-20.200333", "-70.120740", "1500.00"),
    ("CL-ANT-PRT", "Puerto de Antofagasta (ATI)", TipoZonaGeocerca.PUERTO, "Antofagasta, Chile", "Enlace portuario secundario", "-23.652400", "-70.404200", "2000.00"),
    ("FR-TQM-CHG", "Frontera Tambo Quemado / Chungará", TipoZonaGeocerca.FRONTERA, "Oruro (BO) / Arica (CL)", "Complejo fronterizo integrado ACI 24/7", "-18.277893", "-69.002026", "3500.00"),
    ("FR-PSG-COL", "Frontera Pisiga / Colchane", TipoZonaGeocerca.FRONTERA, "Oruro (BO) / Tarapacá (CL)", "Complejo fronterizo integrado ACI 24/7", "-19.273484", "-68.616419", "3500.00"),
    ("FR-AVR-OLL", "Frontera Avaroa / Ollagüe", TipoZonaGeocerca.FRONTERA, "Potosí (BO) / Antofagasta (CL)", "Paso fronterizo secundario", "-21.224224", "-68.253452", "3500.00"),
    ("CL-ARI-LLU", "Antepuerto Valle de Lluta (TPA)", TipoZonaGeocerca.CONTROL, "Arica, Chile", "Control previo de turno DPU-B en Arica", "-18.414800", "-70.298100", "1500.00"),
    ("BO-PAT-CTL", "Control y Retén Patacamaya (RN-1 / RN-4)", TipoZonaGeocerca.CONTROL, "Patacamaya, La Paz, Bolivia", "Bifurcación troncal y peaje Vías Bolivia", "-17.232675", "-67.920253", "3000.00"),
    ("BO-CAR-BAS", "Báscula y Empalme Caracollo (RN-1 / RN-4)", TipoZonaGeocerca.CONTROL, "Caracollo, Oruro, Bolivia", "Control de peso por eje Vías Bolivia", "-17.649103", "-67.208530", "2500.00"),
    ("BO-CBB-WPT", "Paso Troncal Cochabamba (RN-4)", TipoZonaGeocerca.CONTROL, "Cochabamba, Bolivia", "Punto de control intermedio eje central", "-17.401246", "-66.167568", "4000.00"),
    ("BO-ORU-PSC", "Plataforma Puerto Seco Cala Caja (Oruro)", TipoZonaGeocerca.CONTROL, "Oruro, Bolivia", "Enlace Puerto Seco Km 7 norte RN-1", "-17.904500", "-67.142000", "1800.00"),
    ("ADU-LPB-INT", "Aduana Interior La Paz (El Alto)", TipoZonaGeocerca.CONTROL, "El Alto, Bolivia", "Recinto aduanero interior / levante DIM", "-16.533800", "-68.185500", "1500.00"),
    ("ADU-ORU-PG", "Aduana Interior Oruro (Pasto Grande)", TipoZonaGeocerca.CONTROL, "Oruro, Bolivia", "Recinto aduanero interior Km 23 RN-1", "-17.781000", "-67.175000", "2000.00"),
    ("ADU-SRZ-PI", "Aduana Interior Santa Cruz (Pampa de la Isla)", TipoZonaGeocerca.CONTROL, "Santa Cruz de la Sierra, Bolivia", "Recinto aduanero interior / levante DIM", "-17.743600", "-63.116500", "1800.00"),
    ("BO-LPB-AIR", "Aeropuerto Int. El Alto (Aduana Aeropuerto)", TipoZonaGeocerca.CONTROL, "El Alto, Bolivia", "Nodo intermodal aéreo referencial (LPB)", "-16.512221", "-68.190266", "2000.00"),
    ("BO-SRZ-VVI", "Aeropuerto Int. Viru Viru (VVI)", TipoZonaGeocerca.CONTROL, "Santa Cruz de la Sierra, Bolivia", "Nodo intermodal aéreo referencial (VVI)", "-17.647339", "-63.134411", "2200.00"),
    ("BO-ORU-FCA", "Estación Ferroviaria Oruro (FCA)", TipoZonaGeocerca.CONTROL, "Oruro, Bolivia", "Nodo intermodal ferroviario referencial", "-17.974054", "-67.109817", "1500.00"),
]

RUTAS_DATA = [
    ("R-ARI-LPB", "Puerto Arica -> El Alto (Tambo Quemado)", "486.26", "1850.00", ["CL-ARI-PRT", "CL-ARI-LLU", "FR-TQM-CHG", "BO-PAT-CTL", "ADU-LPB-INT", "BO-LPB-HQ"]),
    ("R-ARI-ORU", "Puerto Arica -> Oruro (Tambo Quemado)", "536.14", "1920.00", ["CL-ARI-PRT", "CL-ARI-LLU", "FR-TQM-CHG", "BO-PAT-CTL", "BO-CAR-BAS", "ADU-ORU-PG", "BO-ORU-PSC", "BO-ORU-HUB"]),
    ("R-ARI-SRZ", "Puerto Arica -> Santa Cruz (Eje Central)", "1198.82", "3650.00", ["CL-ARI-PRT", "FR-TQM-CHG", "BO-PAT-CTL", "BO-CAR-BAS", "BO-ORU-HUB", "BO-CBB-WPT", "ADU-SRZ-PI", "BO-SRZ-SUC"]),
    ("R-IQQ-ORU", "Puerto Iquique / ZOFRI -> Oruro (Pisiga)", "488.81", "1890.00", ["CL-IQQ-PRT", "CL-IQQ-ZOF", "FR-PSG-COL", "BO-ORU-HUB"]),
    ("R-IQQ-SRZ", "Puerto Iquique / ZOFRI -> Santa Cruz (Pisiga / RN-4)", "1184.63", "3580.00", ["CL-IQQ-PRT", "CL-IQQ-ZOF", "FR-PSG-COL", "BO-ORU-HUB", "BO-CAR-BAS", "BO-CBB-WPT", "ADU-SRZ-PI", "BO-SRZ-SUC"]),
    ("R-ANT-ORU", "Puerto Antofagasta -> Oruro (Avaroa / Ollagüe)", "956.15", "2450.00", ["CL-ANT-PRT", "FR-AVR-OLL", "BO-ORU-HUB"]),
    ("R-LPB-ARI", "El Alto -> Puerto Arica (Exportación Tambo Quemado)", "486.26", "1780.00", ["BO-LPB-HQ", "ADU-LPB-INT", "BO-PAT-CTL", "FR-TQM-CHG", "CL-ARI-LLU", "CL-ARI-PRT"]),
    ("R-SRZ-ARI", "Santa Cruz -> Puerto Arica (Exportación Eje Central)", "1198.82", "3520.00", ["BO-SRZ-SUC", "ADU-SRZ-PI", "BO-CBB-WPT", "BO-ORU-HUB", "BO-CAR-BAS", "BO-PAT-CTL", "FR-TQM-CHG", "CL-ARI-PRT"]),
    ("R-ORU-IQQ", "Oruro -> Puerto Iquique (Exportación Pisiga)", "488.81", "1820.00", ["BO-ORU-HUB", "FR-PSG-COL", "CL-IQQ-ZOF", "CL-IQQ-PRT"]),
    ("R-ORU-ANT", "Oruro -> Puerto Antofagasta (Exportación Avaroa / Ollagüe)", "956.15", "2380.00", ["BO-ORU-HUB", "FR-AVR-OLL", "CL-ANT-PRT"]),
]

BAHIAS_DATA = [
    ("B-01", "CFS El Alto - Sede Central LogiCorp"),
    ("B-02", "CFS El Alto - Sede Central LogiCorp"),
    ("B-03", "CFS El Alto - Sede Central LogiCorp"),
    ("B-04", "CFS El Alto - Sede Central LogiCorp"),
    ("Q-01", "CFS El Alto - Sede Central LogiCorp"),
    ("ORU-B01", "Posta Operativa y Patio Oruro"),
    ("SRZ-B01", "CFS Santa Cruz - Sucursal Parque Industrial"),
]

_SUFIJOS_PLACA = ("LPZ", "LPT", "ORU", "CBB", "SCZ")
_TIPOS_UNIDAD = (
    "Furgón seco · Volvo FH 460",
    "Furgón seco · Volvo FH 500",
    "Furgón seco · Scania R450",
    "Plataforma con lona · Mercedes Actros 2645",
    "Sider / Cortinero · Scania G410",
    "Plataforma con lona · Volvo FMX 440",
    "Furgón seco · Mercedes Axor 2544",
)
_CIUDADES_CORREDOR = (
    "El Alto, Bolivia",
    "La Paz, Bolivia",
    "Oruro, Bolivia",
    "Cochabamba, Bolivia",
    "Santa Cruz de la Sierra, Bolivia",
    "Arica, Chile",
    "Iquique, Chile",
)
_SUFIJOS_EMPRESA = ("S.R.L.", "S.A.", "Ltda.")


def _generar_clientes(fake: Faker, rng: random.Random) -> dict[str, Cliente]:
    clientes: dict[str, Cliente] = {}
    nits_usados: set[str] = set()

    for clave, datos in CLIENTES_DEMO_USUARIOS.items():
        nits_usados.add(datos["nit_rut"])
        clientes[clave] = Cliente.objects.create(
            razon_social=datos["razon_social"],
            nit_rut=datos["nit_rut"],
            telefono=datos["telefono"],
            correo_contacto=datos["correo_contacto"],
            direccion=datos["direccion"],
            estado=EstadoCliente.ACTIVO,
        )

    for idx in range(1, 10):
        ciudad = rng.choice(_CIUDADES_CORREDOR)
        es_chile = ciudad.endswith("Chile")
        while True:
            nit = (
                f"{rng.randint(70000000, 79999999)}-{rng.randint(0, 9)}"
                if es_chile
                else str(rng.randint(1000000000, 9999999999))
            )
            if nit not in nits_usados:
                nits_usados.add(nit)
                break

        razon = f"{fake.company()} {rng.choice(_SUFIJOS_EMPRESA)}"
        telefono = (
            f"+56 9 {rng.randint(7000, 9999)} {rng.randint(1000, 9999)}"
            if es_chile
            else f"+591 7{rng.randint(1000000, 9999999)}"
        )
        dominio = f"cliente{idx}.{'cl' if es_chile else 'bo'}"
        correo = f"logistica@{dominio}"
        direccion = f"{fake.street_address()}, {ciudad}"

        clientes[f"gen_{idx}"] = Cliente.objects.create(
            razon_social=razon,
            nit_rut=nit,
            telefono=telefono,
            correo_contacto=correo,
            direccion=direccion,
            estado=EstadoCliente.ACTIVO,
        )

    return clientes


def _generar_camiones(rng: random.Random, total: int = 10) -> list[Camion]:
    camiones: list[Camion] = []
    placas_usadas: set[str] = set()
    capacidades = (Decimal("22000.00"), Decimal("24000.00"), Decimal("26000.00"), Decimal("28000.00"))

    for idx in range(total):
        while True:
            placa = f"{rng.randint(1000, 6999)}-{rng.choice(_SUFIJOS_PLACA)}"
            if placa not in placas_usadas:
                placas_usadas.add(placa)
                break

        estado = EstadoCamion.MANTENIMIENTO if idx == total - 1 else EstadoCamion.DISPONIBLE
        camiones.append(
            Camion.objects.create(
                placa=placa,
                tipo_unidad=rng.choice(_TIPOS_UNIDAD),
                capacidad_kg=rng.choice(capacidades),
                estado=estado,
            )
        )

    return camiones


def _generar_conductores(fake: Faker, rng: random.Random, total: int = 9) -> list[Conductor]:
    conductores: list[Conductor] = []
    licencias_usadas: set[str] = set()

    for idx in range(total):
        while True:
            licencia = f"Cat. C · {rng.randint(2000000, 8999999)}"
            if licencia not in licencias_usadas:
                licencias_usadas.add(licencia)
                break

        vinculacion = TipoVinculacion.PROPIO if idx < (total * 2) // 3 else TipoVinculacion.AGREGADO
        conductores.append(
            Conductor.objects.create(
                nombre_completo=f"{fake.first_name()} {fake.last_name()}",
                licencia=licencia,
                telefono=f"+591 7{rng.randint(1000000, 9999999)}",
                tipo_vinculacion=vinculacion,
            )
        )

    return conductores


def poblar_catalogos(*, clave_demo: str = "demo1234", seed: int = 2026) -> dict:
    """Crea catálogos geográficos fijos y catálogos operativos generados con Faker."""
    fake = Faker("es_ES")
    fake.seed_instance(seed)
    rng = random.Random(seed)

    geocercas: dict[str, Geocerca] = {}
    for codigo, nombre, tipo, ciudad, cat, lat, lng, radio in GEOCERCAS_DATA:
        geocercas[codigo] = Geocerca.objects.create(
            codigo=codigo,
            nombre_zona=nombre,
            tipo_zona=tipo,
            ciudad_pais=ciudad,
            categoria_operativa=cat,
            latitud_centro=Decimal(lat),
            longitud_centro=Decimal(lng),
            radio_metros=Decimal(radio),
        )

    rutas: dict[str, Ruta] = {}
    ruta_nodos: dict[str, list[Geocerca]] = {}
    for codigo, nombre, dist, tarifa, nodos in RUTAS_DATA:
        ruta = Ruta.objects.create(
            codigo=codigo,
            nombre=nombre,
            distancia_km=Decimal(dist),
            tarifa_base_usd=Decimal(tarifa),
        )
        nodos_objs: list[Geocerca] = []
        for orden, cod_geo in enumerate(nodos, start=1):
            geo = geocercas[cod_geo]
            RutaGeocerca.objects.create(ruta=ruta, geocerca=geo, orden=orden)
            nodos_objs.append(geo)
        rutas[codigo] = ruta
        ruta_nodos[codigo] = nodos_objs

    clientes = _generar_clientes(fake, rng)
    usuarios = poblar_usuarios(clientes, clave_demo=clave_demo)
    camiones = _generar_camiones(rng, total=10)
    conductores = _generar_conductores(fake, rng, total=9)

    bahias: dict[str, BahiaTransito] = {}
    for codigo, recinto in BAHIAS_DATA:
        bahias[codigo] = BahiaTransito.objects.create(
            recinto_cfs=recinto,
            codigo_bahia=codigo,
            estado=EstadoBahia.LIBRE,
        )

    return {
        "geocercas": geocercas,
        "rutas": rutas,
        "ruta_nodos": ruta_nodos,
        "clientes": clientes,
        "usuarios": usuarios,
        "camiones": camiones,
        "conductores": conductores,
        "bahias": bahias,
    }
