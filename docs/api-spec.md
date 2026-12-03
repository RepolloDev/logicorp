# Especificación de API del backend de LogiCorp

Este documento define el contrato HTTP de la API en `/backend` sobre **Django 5.2 + Django REST Framework** (gestionado con **`uv`**), la matriz de permisos JWT por rol y el almacenamiento híbrido de archivos. La capa de datos ya implementada en `/backend/logicorp/models/` (20 tablas, 9 vistas SQL, 27 triggers `django-pgtrigger` y funciones PL/pgSQL) se documenta en [diccionario-datos.md](diccionario-datos.md).

La colección ejecutable de pruebas para estas rutas vive en `/api/` (formato Bruno).

> Nota de estado: `/backend/config/urls.py` expone únicamente `admin/` mientras la capa de datos y semillas quedan listas; las rutas de la sección 2 constituyen el contrato a implementar sobre `logicorp.models`.

---

## 1. Autenticación JWT, auditoría y matriz de roles

Toda la API utiliza **JWT (`djangorestframework-simplejwt`)** configurado en `/backend/config/settings.py` y enviado en `Authorization: Bearer <access_token>`.

- **Duración:** `access` de `30 min` (`JWT_ACCESS_MINUTES`), `refresh` de `7 días` (`JWT_REFRESH_DAYS`) con rotación (`ROTATE_REFRESH_TOKENS = True`) y lista negra (`BLACKLIST_AFTER_ROTATION = True`).
- **Contexto de auditoría (`logicorp.middleware.AuditoriaContextMiddleware`):** envuelve cada solicitud de escritura autenticada en `transaction.atomic()` y fija `SET LOCAL logicorp.usuario_id` y `SET LOCAL logicorp.motivo` para los 11 triggers `auditoria_<entidad>`.
- **Códigos legibles generados en PostgreSQL:** el backend no formatea códigos manualmente; los triggers `solicitud_generar_codigo`, `envio_generar_codigo`, `viaje_generar_codigo` y `factura_generar_numero` generan `SOL-YYYY-NNN`, `LGC-YYYY-NNNN`, `VJ-NN` y `FAC-YYYY-NNNN` automáticamente al insertar o emitir.
- **Aislamiento de privacidad financiera:** el rol `cliente` consulta `v_cliente_envios` y nunca recibe `pi_usd`, `costo_interno_*`, `margen_neto_usd`, gastos con `es_facturable_cliente = false` ni hitos con `visible_cliente = false`.
- **Excepción de telemetría GPS (`/api/gps/*`):** protegido por JWT para `admin` y `operador_interno`, con soporte opcional de encabezado `X-GPS-API-Key` para emisores externos automatizados.

| Rol (`rol_usuario`) | Alcance principal |
|---|---|
| `admin` | Control total de todos los módulos, catálogos, bajas, usuarios, auditoría y simulador GPS |
| `operador_interno` | Tablero (solo KPIs operativos), Solicitudes, Envíos, Viajes, Catálogos operativos (Clientes sin baja, Camiones, Conductores) y Simulador GPS |
| `operador_almacen` | Envíos (consulta y pestaña Almacén/POD) y gestión completa de Almacén CFS y Bahías |
| `gerente` | Solo lectura en Tablero (incluye KPIs financieros), Solicitudes, Envíos, Viajes, Almacén y Auditoría; nunca puede ejecutar mutaciones ni resolver alertas |
| `cliente` | Acceso exclusivo a `/api/cliente/*` filtrado estrictamente por `request.user.id_cliente` |

---

## 2. Contrato de endpoints por módulo del backend

Prefijo base en todos los entornos: `/api`.

### 2.1 Autenticación (`/api/auth/*`)

| Ruta | Métodos | Roles | Objetivo y uso | Flujo de datos | Tablas / Vistas / Triggers |
|---|---|---|---|---|---|
| `/api/auth/login/` | `POST` | Público | Iniciar sesión y emitir par de tokens JWT | Entrada: `{correo, password}` -> Salida: `{access, refresh, user, redirect_to}` | `usuario`, `cliente` |
| `/api/auth/register/` | `POST` | Público | Autoregistro de nueva empresa cliente y su usuario | Entrada: `{razon_social, nit_rut, telefono, direccion, nombre, correo, password}` -> Salida: `{access, refresh, user, redirect_to}` | `cliente`, `usuario`, `auditoria_<entidad>` |
| `/api/auth/refresh/` | `POST` | Público (con refresh válido) | Renovar `access` token expirado sin cerrar sesión | Entrada: `{refresh}` -> Salida: `{access, refresh}` | Token blacklist SimpleJWT |
| `/api/auth/me/` | `GET` | Todos autenticados | Recuperar perfil, rol y `cliente_id` del usuario vigente | Entrada: header `Bearer` -> Salida: `SessionUser` | `usuario`, `cliente` |
| `/api/auth/logout/` | `POST` | Todos autenticados | Invalidar el `refresh` token actual | Entrada: `{refresh}` -> Salida: `{ok: true}` | Token blacklist SimpleJWT |

### 2.2 Tablero operativo, financiero y alertas (`/api/tablero/`, `/api/alertas/*`)

| Ruta | Métodos | Roles | Objetivo y uso | Flujo de datos | Tablas / Vistas / Triggers |
|---|---|---|---|---|---|
| `/api/tablero/` | `GET` | `admin`, `operador_interno`, `gerente` | Cargar en una sola consulta los KPIs operativos, KPIs financieros (solo `admin`/`gerente`), viajes en ruta y alertas abiertas | Entrada: query opcional `?solo_alertas=true` -> Salida: `{kpisOperativos, kpisFinancieros?, viajesEnRuta, alertasActivas}` | `v_tablero_kpis`, `v_viajes_resumen`, `alerta` |
| `/api/alertas/{id}/resolver/` | `PATCH` | `admin`, `operador_interno` | Marcar una alerta operativa como resuelta con motivo obligatorio | Entrada: `{motivo}` -> Salida: `{ok: true, alerta}` | `alerta`, `auditoria_<entidad>` |

### 2.3 Solicitudes comerciales (`/api/solicitudes/*`)

| Ruta | Métodos | Roles | Objetivo y uso | Flujo de datos | Tablas / Vistas / Triggers |
|---|---|---|---|---|---|
| `/api/solicitudes/` | `GET` | `admin`, `operador_interno`, `gerente` | Listar solicitudes con filtros por estado o búsqueda | Entrada: `?estado=&q=` -> Salida: `SolicitudResumen[]` | `solicitud_servicio`, `cliente`, `v_rutas_detalle` |
| `/api/solicitudes/crear/` | `POST` | `admin`, `operador_interno` | Registrar nueva solicitud comercial ya cotizada | Entrada: `{id_cliente, id_ruta, tipo_operacion, modalidad, peso_kg, cantidad_bultos, ppi_usd, pi_usd, notas_acuerdo}` -> Salida: `SolicitudResumen` | `solicitud_servicio`, `auditoria_<entidad>` |
| `/api/solicitudes/{id}/` | `GET`, `PATCH` | `GET`: `admin`, `operador_interno`, `gerente`; `PATCH`: `admin`, `operador_interno` | Leer o actualizar cotización de una solicitud `Abierta` o `Cotizada` | `PATCH` entrada: datos de carga/ruta/tarifas -> Salida: `SolicitudResumen` | `solicitud_servicio`, `auditoria_<entidad>` |
| `/api/solicitudes/{id}/consolidar/` | `POST` | `admin`, `operador_interno` | Convertir solicitud en orden de envío (`Registrado`), crear factura preliminar y adjuntar contrato PDF opcional | Entrada `multipart/form-data`: campos de acuerdo + `contrato_pdf?` -> Salida: `SolicitudResumen` con `envioId` y `envioCodigo` | `solicitud_servicio`, `envio`, `factura`, `documento_envio`, `hito_seguimiento`, `solicitud_validar_consolidacion`, `envio_validar_reglas` |
| `/api/solicitudes/{id}/rechazar/` | `POST` | `admin`, `operador_interno` | Cerrar solicitud comercial con motivo obligatorio | Entrada: `{motivo}` -> Salida: `SolicitudResumen` | `solicitud_servicio`, `auditoria_<entidad>` |

### 2.4 Órdenes de envío, aduana, documentos, gastos y facturación (`/api/envios/*`, `/api/documentos/*`, `/api/gastos/*`, `/api/facturas/*`)

| Ruta | Métodos | Roles | Objetivo y uso | Flujo de datos | Tablas / Vistas / Triggers |
|---|---|---|---|---|---|
| `/api/envios/` | `GET`, `POST` | `GET`: `admin`, `operador_interno`, `operador_almacen`, `gerente`; `POST`: `admin`, `operador_interno` | Listar órdenes de envío o crear un envío directo (genera acuerdo, envío y factura preliminar) | `POST` entrada `multipart/form-data`: `{id_cliente, id_ruta, tipo_operacion, modalidad, peso_kg, cantidad_bultos, ppi_usd, pi_usd, notas_acuerdo, contrato_pdf?}` -> Salida: `EnvioResumen` | `v_envios_resumen`, `solicitud_servicio`, `envio`, `factura`, `documento_envio`, `envio_validar_reglas` |
| `/api/envios/{id}/` | `GET` | `admin`, `operador_interno`, `operador_almacen`, `gerente` | Obtener expediente completo del envío (timeline, aduana, documentos, gastos, factura, movimientos de almacén y POD) | Entrada: `id` o `codigo_seguimiento` -> Salida: `EnvioDetalle` | `v_envios_resumen`, `v_facturas_resumen`, `v_rutas_detalle`, `v_viajes_resumen`, `hito_seguimiento`, `tramite_aduanero`, `documento_envio`, `gasto_imprevisto`, `movimiento_almacen` |
| `/api/envios/{id}/pausar/` | `POST` | `admin`, `operador_interno` | Pausar temporalmente un envío antes de iniciar ruta (`Registrado` o `VerificadoOrigen`) | Entrada: `{motivo}` -> Salida: `EnvioDetalle` | `envio`, `hito_seguimiento`, `envio_validar_reglas`, `auditoria_<entidad>` |
| `/api/envios/{id}/reanudar/` | `POST` | `admin`, `operador_interno` | Reactivar un envío en `EnPausa` restaurando `estado_previo_pausa` | Entrada: `{motivo}` -> Salida: `EnvioDetalle` | `envio`, `hito_seguimiento`, `auditoria_<entidad>` |
| `/api/envios/{id}/cancelar/` | `POST` | `admin`, `operador_interno` | Cancelar un envío antes de iniciar ruta y liberar bahía/viaje si existían | Entrada: `{motivo}` -> Salida: `EnvioDetalle` | `envio`, `bahia_transito`, `hito_seguimiento`, `auditoria_<entidad>` |
| `/api/envios/{id}/hitos/` | `POST` | `admin`, `operador_interno`, `operador_almacen` | Agregar una observación manual al historial de seguimiento | Entrada: `{modulo, descripcion, visible_cliente}` -> Salida: `EnvioDetalle` | `hito_seguimiento` |
| `/api/envios/{id}/aduana/` | `PUT` | `admin`, `operador_interno` | Crear o actualizar el trámite DIM/DEX, canal y adjunto de levante | Entrada `multipart/form-data`: `{aduana, tipo_documento, nro_documento, canal, estado, observaciones?, archivo_pdf?}` -> Salida: `EnvioDetalle` | `tramite_aduanero`, `tramite_aduanero_validar`, `tramite_aduanero_sincronizar` |
| `/api/envios/{id}/documentos/` | `POST` | `admin`, `operador_interno` | Subir nuevo documento al expediente del envío | Entrada `multipart/form-data`: `{tipo, nombre_archivo, visible_cliente, archivo_pdf}` -> Salida: `EnvioDetalle` | `documento_envio`, `hito_seguimiento` |
| `/api/documentos/{docId}/` | `PATCH`, `DELETE` | `admin`, `operador_interno` | Editar metadatos/archivo o eliminar un documento del envío | `PATCH` `multipart/form-data` o `DELETE` -> Salida: `EnvioDetalle` | `documento_envio`, `auditoria_<entidad>` |
| `/api/envios/{id}/gastos/` | `POST` | `admin`, `operador_interno` | Registrar un gasto imprevisto (facturable o interno) | Entrada `multipart/form-data`: `{concepto, monto_usd, es_facturable_cliente, archivo_respaldo?}` -> Salida: `EnvioDetalle` | `gasto_imprevisto`, `gasto_validar_respaldo`, `v_facturas_resumen` |
| `/api/gastos/{gastoId}/` | `PATCH`, `DELETE` | `admin`, `operador_interno` | Actualizar o eliminar un gasto mientras la factura no esté cerrada | `PATCH` `multipart/form-data` o `DELETE` -> Salida: `EnvioDetalle` | `gasto_imprevisto`, `gasto_validar_respaldo`, `v_facturas_resumen` |
| `/api/facturas/{envioId}/estado/` | `PATCH` | `admin`, `operador_interno` | Registrar pago (`Pagada` con `referencia_pago`) o anulación (`Anulada` con `motivo`) | Entrada: `{estado_cobro, referencia_pago?, motivo?}` -> Salida: `EnvioDetalle` | `factura`, `v_facturas_resumen`, `auditoria_<entidad>` |

### 2.5 Programación y control de viajes (`/api/viajes/*`)

| Ruta | Métodos | Roles | Objetivo y uso | Flujo de datos | Tablas / Vistas / Triggers |
|---|---|---|---|---|---|
| `/api/viajes/` | `GET`, `POST` | `GET`: `admin`, `operador_interno`, `gerente`; `POST`: `admin`, `operador_interno` | Listar viajes con ocupación y telemetría, o programar un nuevo viaje FCL/LCL | `POST` entrada: `{id_ruta, id_camion, id_conductor, modalidad, nro_crt, nro_mic_dta, fecha_salida, envio_ids[]}` -> Salida: `ViajeResumen` | `v_viajes_resumen`, `viaje`, `envio`, `envio_validar_reglas` |
| `/api/viajes/{id}/` | `GET`, `PATCH` | `GET`: `admin`, `operador_interno`, `gerente`; `PATCH`: `admin`, `operador_interno` | Ver detalle del viaje o editarlo mientras esté en estado `Programado` | `PATCH` entrada: campos del viaje + `envio_ids[]` -> Salida: `ViajeResumen` | `v_viajes_resumen`, `viaje`, `envio`, `envio_validar_reglas` |
| `/api/viajes/{id}/iniciar/` | `POST` | `admin`, `operador_interno` | Pasar viaje a `En Ruta`; el trigger actualiza camión, envíos, bahías de origen y punto GPS inicial | Entrada: `{}` -> Salida: `ViajeResumen` | `viaje`, `viaje_sincronizar_flota_envios` |
| `/api/viajes/{id}/finalizar/` | `POST` | `admin`, `operador_interno` | Cerrar viaje `En Ruta` y liberar la unidad vehicular a `Disponible` | Entrada: `{}` -> Salida: `ViajeResumen` | `viaje`, `viaje_sincronizar_flota_envios` |
| `/api/viajes/{id}/cancelar/` | `POST` | `admin`, `operador_interno` | Cancelar viaje `Programado` con motivo y desvincular sus envíos | Entrada: `{motivo}` -> Salida: `ViajeResumen` | `viaje`, `viaje_sincronizar_flota_envios`, `auditoria_<entidad>` |

### 2.6 Almacén CFS y bahías (`/api/almacen/*`)

| Ruta | Métodos | Roles | Objetivo y uso | Flujo de datos | Tablas / Vistas / Triggers |
|---|---|---|---|---|---|
| `/api/almacen/bahias/` | `GET`, `POST` | `GET`: `admin`, `operador_almacen`, `gerente`; `POST`: `admin`, `operador_almacen` | Consultar grilla de bahías por recinto o crear nueva bahía | `GET ?recinto=` -> `BahiaResumen[]`; `POST {recinto_cfs, codigo_bahia}` -> `BahiaResumen` | `v_almacen_bahias`, `bahia_transito` |
| `/api/almacen/bahias/{id}/` | `PATCH`, `DELETE` | `admin`, `operador_almacen` | Renombrar o eliminar una bahía en estado `Libre` | `PATCH {recinto_cfs, codigo_bahia}` / `DELETE` -> `{ok: true}` | `bahia_transito`, `auditoria_<entidad>` |
| `/api/almacen/colas/` | `GET` | `admin`, `operador_almacen`, `gerente` | Obtener colas de envíos pendientes de recepción en origen y arribos en destino | Sin body -> `{recepcionOrigen, arribosDestino}` | `v_almacen_colas` |
| `/api/almacen/check-in/` | `POST` | `admin`, `operador_almacen` | Registrar recepción física (origen o destino) con báscula, bultos y precinto; el trigger decide si pasa a bahía ocupada o cuarentena | Entrada: `{id_envio, id_bahia, etapa, peso_bascula_kg, bultos_recibidos, precinto_intacto, observaciones?}` -> Salida: `{bahia, envio, cuarentena, motivosAnomalia}` | `movimiento_almacen`, `movimiento_almacen_validar`, `movimiento_almacen_aplicar`, `v_almacen_bahias` |
| `/api/almacen/cuarentena/{envioId}/resolver/` | `POST` | `admin`, `operador_almacen` | Liberar carga en cuarentena hacia `EnAlmacen` o cancelar el envío con motivo obligatorio | Entrada: `{resolucion: "liberar" | "cancelar", motivo}` -> Salida: `{envio, bahia}` | `envio`, `bahia_transito`, `alerta`, `hito_seguimiento`, `auditoria_<entidad>` |
| `/api/almacen/check-out/` | `POST` | `admin`, `operador_almacen` | Entregar carga al receptor final (POD), subir comprobante, liberar bahía y emitir factura | Entrada `multipart/form-data`: `{id_envio, receptor_entrega, comprobante_entrega?}` -> Salida: `{envio, bahia, factura}` | `movimiento_almacen`, `movimiento_almacen_validar`, `movimiento_almacen_aplicar`, `v_facturas_resumen` |

### 2.7 Catálogos, rutas, usuarios y auditoría (`/api/catalogos/*`)

| Ruta | Métodos | Roles | Objetivo y uso | Flujo de datos | Tablas / Vistas / Triggers |
|---|---|---|---|---|---|
| `/api/catalogos/clientes/` | `GET`, `POST` | `admin`, `operador_interno` | Listar cartera (con `?q=` y `?estado=`) o registrar nuevo cliente | `POST {razon_social, nit_rut, telefono, correo_contacto, direccion}` -> `ClienteResumen` | `cliente`, `auditoria_<entidad>` |
| `/api/catalogos/clientes/{id}/` | `GET`, `PATCH`, `DELETE` | `GET`/`PATCH`: `admin`, `operador_interno`; `DELETE`: `admin` | Ver, editar o eliminar cliente sin historial | `PATCH` campos de cliente -> `ClienteResumen` | `cliente`, `auditoria_<entidad>` |
| `/api/catalogos/clientes/{id}/estado/` | `PATCH` | `admin` (todos), `operador_interno` (`Activo`/`Pausado`) | Cambiar estado comercial (`Activo`, `Pausado`, `Baja`) con motivo | Entrada: `{estado, motivo}` -> `ClienteResumen` | `cliente`, `auditoria_<entidad>` |
| `/api/catalogos/camiones/` | `GET`, `POST` | `admin`, `operador_interno` | Listar flota o registrar unidad | `POST {placa, tipo_unidad, capacidad_kg, estado}` -> `CamionResumen` | `camion`, `auditoria_<entidad>` |
| `/api/catalogos/camiones/{id}/` | `GET`, `PATCH`, `DELETE` | `GET`/`PATCH`: `admin`, `operador_interno`; `DELETE`: `admin` | Consultar, editar o eliminar unidad (bloqueado por trigger si está `En Ruta`) | `PATCH` datos de unidad -> `CamionResumen` | `camion`, `camion_bloquear_en_ruta` |
| `/api/catalogos/conductores/` | `GET`, `POST` | `admin`, `operador_interno` | Listar conductores con disponibilidad derivada o registrar chofer | `POST {nombre_completo, licencia, telefono, tipo_vinculacion}` -> `ConductorResumen` | `v_conductores_disponibilidad`, `conductor` |
| `/api/catalogos/conductores/{id}/` | `GET`, `PATCH`, `DELETE` | `GET`/`PATCH`: `admin`, `operador_interno`; `DELETE`: `admin` | Consultar, editar o eliminar conductor (bloqueado por trigger si está `En Ruta`) | `PATCH` datos del conductor -> `ConductorResumen` | `v_conductores_disponibilidad`, `conductor`, `conductor_bloquear_en_ruta` |
| `/api/catalogos/rutas/` | `GET`, `POST` | `GET`: todos autenticados; `POST`: `admin` | Listar corredores bidireccionales con nodos o crear nuevo corredor | `POST {codigo, nombre, distancia_km, tarifa_base_usd, nodos_codigos[]}` -> `Ruta` | `v_rutas_detalle`, `ruta`, `ruta_geocerca` |
| `/api/catalogos/rutas/{id}/` | `GET`, `PATCH`, `DELETE` | `GET`: todos autenticados; `PATCH`/`DELETE`: `admin` | Leer, editar secuencia de nodos o eliminar ruta sin envíos/viajes | `PATCH` campos de ruta + `nodos_codigos[]` -> `Ruta` | `v_rutas_detalle`, `ruta`, `ruta_geocerca` |
| `/api/catalogos/geocercas/` | `GET`, `POST` | `GET`: todos autenticados; `POST`: `admin` | Listar geocercas (opcional `?tipo=`) o crear nueva geocerca | `POST {codigo, nombre_zona, tipo_zona, ciudad_pais, categoria_operativa, latitud_centro, longitud_centro, radio_metros}` -> `Geocerca` | `geocerca`, `auditoria_<entidad>` |
| `/api/catalogos/geocercas/{id}/` | `GET`, `PATCH`, `DELETE` | `GET`: todos autenticados; `PATCH`/`DELETE`: `admin` | Consultar, editar o eliminar geocerca (restringido si pertenece a alguna ruta) | `PATCH` datos de geocerca -> `Geocerca` | `geocerca`, `ruta_geocerca` |
| `/api/catalogos/usuarios/` | `GET`, `POST` | `admin` | Listar cuentas o crear usuario con rol y cliente vinculado opcional | `POST {nombre, correo, rol, id_cliente?, activo, password}` -> `UsuarioResumen` | `usuario`, `cliente`, `auditoria_<entidad>` |
| `/api/catalogos/usuarios/{id}/` | `GET`, `PATCH`, `DELETE` | `admin` | Ver, editar o eliminar cuenta de usuario | `PATCH` datos de usuario -> `UsuarioResumen` | `usuario`, `auditoria_<entidad>` |
| `/api/catalogos/usuarios/{id}/reset-password/` | `POST` | `admin` | Restablecer contraseña: NIT/RUT automático para clientes o clave temporal editable para personal interno | Entrada: `{password_temporal?}` -> `{ok: true, passwordTemporal}` | `usuario`, `cliente`, `auditoria_<entidad>` |
| `/api/catalogos/auditoria/` | `GET` | `admin`, `gerente` | Consultar bitácora inmutable con filtros combinados | Query `?q=&entidad=&accion=&desde=&hasta=` -> `RegistroAuditoria[]` | `registro_auditoria`, `usuario` |

### 2.8 Módulo Portal Cliente (`/api/cliente/*`)

Todas las rutas filtran automáticamente por `id_cliente = request.user.id_cliente` y utilizan proyecciones sanitizadas sin datos internos.

| Ruta | Métodos | Roles | Objetivo y uso | Flujo de datos | Tablas / Vistas / Triggers |
|---|---|---|---|---|---|
| `/api/cliente/tablero/` | `GET` | `cliente` | Cargar perfil comercial, métricas resumen propias, viajes activos de sus envíos y listado resumido para el mapa | Sin body -> `{perfil, kpis, viajesActivos, envios}` | `cliente`, `v_cliente_envios`, `v_viajes_resumen` |
| `/api/cliente/solicitudes/` | `GET`, `POST` | `cliente` | Listar solicitudes propias (sin `pi_usd`) o crear nueva solicitud en estado `Abierta` (bloqueada por trigger si el cliente está `Pausado` o `Baja`) | `POST {id_ruta, tipo_operacion, modalidad, peso_kg, cantidad_bultos, notas_acuerdo?}` -> `ClienteSolicitudResumen` | `solicitud_servicio`, `solicitud_validar_consolidacion` |
| `/api/cliente/solicitudes/{id}/` | `PATCH`, `DELETE` | `cliente` | Editar o cancelar una solicitud propia mientras siga en estado `Abierta` | `PATCH` campos de carga/ruta o `DELETE` -> `ClienteSolicitudResumen` / `{ok: true}` | `solicitud_servicio` |
| `/api/cliente/envios/` | `GET` | `cliente` | Listar los envíos propios del cliente | Query opcional `?estado=&q=` -> `ClienteEnvioResumen[]` | `v_cliente_envios` |
| `/api/cliente/envios/{id}/` | `GET` | `cliente` | Ver seguimiento completo del envío propio: hitos públicos, aduana, documentos públicos, gastos facturables, factura y POD | Entrada: `id` o `codigo_seguimiento` -> `ClienteEnvioDetalle` | `v_cliente_envios`, `v_viajes_resumen`, `hito_seguimiento`, `documento_envio`, `gasto_imprevisto`, `tramite_aduanero` |
| `/api/cliente/envios/{id}/documentos/` | `POST` | `cliente` | Adjuntar documentación comercial PDF (Packing List, factura comercial) a un envío abierto | Entrada `multipart/form-data`: `{nombre_archivo, archivo_pdf}` -> `ClienteEnvioDetalle` | `documento_envio`, `hito_seguimiento` |

### 2.9 Telemetría GPS (`/api/gps/*`)

| Ruta | Métodos | Roles | Objetivo y uso | Flujo de datos | Tablas / Vistas / Triggers |
|---|---|---|---|---|---|
| `/api/gps/viajes-activos/` | `GET` | `admin`, `operador_interno` (o `X-GPS-API-Key`) | Listar viajes `En Ruta` con su ruta, geocercas del corredor, envíos asociados y alertas abiertas | Sin body -> `GpsViajeActivo[]` | `v_viajes_resumen`, `v_rutas_detalle`, `v_envios_resumen`, `geocerca`, `alerta` |
| `/api/gps/telemetria/` | `POST` | `admin`, `operador_interno` (o `X-GPS-API-Key`) | Insertar un `punto_gps`; los triggers de PostgreSQL detectan geocerca, calculan progreso/desvío/ETA, actualizan estados de envío/aduana y generan hitos y alertas | Entrada: `{id_viaje, latitud, longitud, velocidad_kmh, duracion_detencion_min?, simular_bloqueo_vial?, simular_demora_aduana?, canal_aduana_simulado?}` -> Salida: `TelemetriaGpsResult` | `punto_gps`, `punto_gps_detectar_geocerca`, `punto_gps_procesar_telemetria`, `tramite_aduanero`, `alerta`, `v_viajes_resumen`, `v_envios_resumen` |

### 2.10 Descarga protegida de archivos

| Ruta | Métodos | Roles | Objetivo y uso | Flujo de datos | Tablas / Vistas / Triggers |
|---|---|---|---|---|---|
| `/api/archivos/descargar/` | `GET` | Todos autenticados (validando propiedad/rol) | Emitir URL prefirmada temporal (producción S3/Supabase Storage) o servir el archivo autenticado (desarrollo local) | Query `?entidad=documento|gasto|aduana|pod&id={id}` -> `302` / stream binario o `{url, expiraEnSegundos}` | `documento_envio`, `gasto_imprevisto`, `tramite_aduanero`, `movimiento_almacen`, `envio` |

---

## 3. Subida y almacenamiento de archivos (`/backend/logicorp/storage.py`)

El almacenamiento híbrido se configura en `/backend/config/settings.py` mediante **`STORAGES`** y **`django-storages[s3]`** controlado por `.env`:

- **Local (`STORAGE_BACKEND=local`, valor por defecto):** guarda en `/backend/media/` (`MEDIA_ROOT`), servido únicamente mediante el endpoint protegido `/api/archivos/descargar/`.
- **Supabase Storage (`STORAGE_BACKEND=supabase`):** conecta al endpoint S3 compatible (`SUPABASE_S3_ENDPOINT_URL`, `SUPABASE_S3_BUCKET_NAME`, `SUPABASE_S3_ACCESS_KEY_ID`, `SUPABASE_S3_SECRET_ACCESS_KEY`) con URLs prefirmadas (`AWS_QUERYSTRING_AUTH = True`, vigencia configurable en `SUPABASE_S3_PRESIGNED_SECONDS = 300`).

### 3.1 Validaciones implementadas en `logicorp.storage.validar_archivo_subido`

1. **Tamaño máximo:** `5 MB` (`MAX_UPLOAD_SIZE_MB=5` en `.env`). Responder `413 Payload Too Large` si se excede.
2. **Tipos MIME, extensión y firma binaria (Python puro, sin `libmagic`):**
   - Contratos (`contrato`) y levantes aduaneros (`tramite_aduanero`): `application/pdf` (`.pdf`, cabecera `%PDF-`).
   - Documentos de envío (`doc_cliente`, `otro`), respaldos de gastos (`gasto_imprevisto`) y comprobantes POD (`movimiento_almacen`): `application/pdf`, `image/jpeg`, `image/png`, `image/webp` verificando cabeceras binarias (`%PDF-`, `\xff\xd8\xff`, `\x89PNG\r\n\x1a\n`, `RIFF`).
3. **Rutas sanitizadas generadas con `UUIDv4` (`logicorp/storage.py`):**
   ```text
   envios/{id_envio}/contratos/{uuid4}.pdf
   envios/{id_envio}/documentos/{uuid4}.{ext}
   envios/{id_envio}/aduana/{uuid4}.pdf
   envios/{id_envio}/gastos/{uuid4}.{ext}
   envios/{id_envio}/pod/{uuid4}.{ext}
   ```
   El nombre legible se conserva en `nombre_archivo`; el archivo físico usa `uuid4().hex` para evitar colisiones y path traversal.
4. **Control de acceso en descarga (`/api/archivos/descargar/`):**
   - `admin`, `operador_interno`, `gerente`: acceso a todos los archivos.
   - `operador_almacen`: acceso a documentos del envío, levantes aduaneros y comprobantes POD.
   - `cliente`: solo archivos de envíos donde `envio.id_cliente == request.user.id_cliente`, bloqueando `documento_envio.visible_cliente = FALSE` y `gasto_imprevisto.es_facturable_cliente = FALSE` (`403 Forbidden`).
   - En `STORAGE_BACKEND=supabase`, el endpoint devuelve una URL prefirmada con vigencia de `300 s`.
5. **Limpieza:** al eliminar `documento_envio` o `gasto_imprevisto`, usar `transaction.on_commit(...)` para borrar el objeto del almacenamiento únicamente tras commit exitoso en PostgreSQL.
