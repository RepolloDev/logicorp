# Diccionario de datos del backend de LogiCorp International S.R.L.

Este documento especifica el modelo relacional de PostgreSQL implementado en `/backend` (`logicorp` y `seed`): 20 tablas físicas normalizadas, 9 vistas SQL (`VIEW`), 4 secuencias de códigos, 4 funciones y 1 procedimiento almacenado PL/pgSQL, 27 triggers gestionados con `django-pgtrigger` y 21 enumerados `TextChoices`.

Diagramas ER en `assets/`:

- PlantUML: [modelo-er.puml](assets/modelo-er.puml), [modelo-er-plantuml.png](assets/modelo-er-plantuml.png), [modelo-er-plantuml.svg](assets/modelo-er-plantuml.svg)
- Mermaid: [modelo-er.mmd](assets/modelo-er.mmd), [modelo-er-mermaid.png](assets/modelo-er-mermaid.png), [modelo-er-mermaid.svg](assets/modelo-er-mermaid.svg)

---

## 1. Tablas físicas

Las tablas físicas almacenan únicamente datos fuente. Ninguna tabla duplica totales calculables (capacidad usada, horas en trámite, disponibilidad de conductor, totales de factura, origen/destino de envío ni ocupación de bahía): esos valores se exponen mediante las vistas de la sección 2 y se gobiernan mediante los triggers de la sección 3.

### 1.1 `cliente`

**Objetivo:** almacenar el catálogo maestro de empresas clientes que contratan transporte internacional y controlar su habilitación comercial.

| Atributo | Tipo de dato | Restricciones | Propósito |
|---|---|---|---|
| `id_cliente` | `BIGINT` | `PRIMARY KEY`, identidad | Identificador único del cliente |
| `razon_social` | `VARCHAR(150)` | `NOT NULL` | Nombre legal de la empresa |
| `nit_rut` | `VARCHAR(30)` | `NOT NULL`, `UNIQUE` | Identificación tributaria (NIT Bolivia o RUT Chile); también sirve como clave temporal por defecto al restablecer cuentas cliente |
| `telefono` | `VARCHAR(30)` | `NULL` | Teléfono de contacto comercial |
| `correo_contacto` | `VARCHAR(150)` | `NULL` | Correo principal de notificaciones y facturación |
| `direccion` | `VARCHAR(255)` | `NULL` | Dirección fiscal o comercial |
| `estado` | `estado_cliente` | `NOT NULL`, `DEFAULT 'Activo'` | Estado comercial que controla si puede crear solicitudes o consolidar envíos |
| `creado_en` | `TIMESTAMPTZ` | `NOT NULL`, `DEFAULT NOW()` | Fecha y hora de alta en catálogo |

### 1.2 `usuario`

**Objetivo:** gestionar cuentas de acceso al sistema, sus credenciales y su rol operativo o vínculo a una empresa cliente.

| Atributo | Tipo de dato | Restricciones | Propósito |
|---|---|---|---|
| `id_usuario` | `BIGINT` | `PRIMARY KEY`, identidad | Identificador único del usuario |
| `id_cliente` | `BIGINT` | `FOREIGN KEY -> cliente(id_cliente) ON DELETE RESTRICT`, `NULL`, `CHECK ((rol = 'cliente' AND id_cliente IS NOT NULL) OR (rol <> 'cliente' AND id_cliente IS NULL))` | Empresa cliente propietaria cuando el rol es `cliente` |
| `nombre` | `VARCHAR(150)` | `NOT NULL` | Nombre completo mostrado en la interfaz y bitácora |
| `correo` | `VARCHAR(150)` | `NOT NULL`, `UNIQUE` | Correo electrónico de autenticación |
| `clave_hash` | `VARCHAR(255)` | `NOT NULL` | Hash seguro de la contraseña (Argon2 / PBKDF2 de Django) |
| `rol` | `rol_usuario` | `NOT NULL` | Perfil de autorización para rutas y datos |
| `activo` | `BOOLEAN` | `NOT NULL`, `DEFAULT TRUE` | Permite inhabilitar el acceso sin borrar historial ni auditoría |
| `creado_en` | `TIMESTAMPTZ` | `NOT NULL`, `DEFAULT NOW()` | Fecha y hora de creación de la cuenta |

### 1.3 `registro_auditoria`

**Objetivo:** conservar una bitácora inmutable de solo lectura de cada creación, modificación, cambio de estado o eliminación en entidades críticas.

| Atributo | Tipo de dato | Restricciones | Propósito |
|---|---|---|---|
| `id_auditoria` | `BIGINT` | `PRIMARY KEY`, identidad | Identificador secuencial del evento auditado |
| `id_usuario` | `BIGINT` | `FOREIGN KEY -> usuario(id_usuario) ON DELETE SET NULL`, `NULL` | Usuario actor; `NULL` cuando el origen es un proceso automático del sistema o GPS |
| `entidad` | `VARCHAR(60)` | `NOT NULL` | Nombre de la entidad afectada (`cliente`, `envio`, `viaje`, `factura`, etc.) |
| `id_registro` | `VARCHAR(60)` | `NOT NULL` | Identificador o código del registro afectado |
| `accion` | `VARCHAR(60)` | `NOT NULL` | Operación ejecutada (`CREAR`, `ACTUALIZAR`, `ELIMINAR`, `CAMBIO_ESTADO`, `RESET_CLAVE`) |
| `detalle_cambio` | `TEXT` | `NOT NULL` | Resumen legible de los valores modificados |
| `motivo` | `TEXT` | `NULL` | Justificación obligatoria en cancelaciones, bajas, anulaciones o resolución de alertas |
| `fecha_hora` | `TIMESTAMPTZ` | `NOT NULL`, `DEFAULT NOW()` | Marca temporal exacta del cambio |

### 1.4 `geocerca`

**Objetivo:** definir zonas geográficas circulares (puertos, fronteras, aduanas interiores, controles viales y almacenes CFS) usadas para componer rutas y detectar posiciones GPS.

| Atributo | Tipo de dato | Restricciones | Propósito |
|---|---|---|---|
| `id_geocerca` | `BIGINT` | `PRIMARY KEY`, identidad | Identificador único de la geocerca |
| `codigo` | `VARCHAR(30)` | `NOT NULL`, `UNIQUE` | Código operativo único (ejemplo: `CL-ARI-PRT`, `FR-TQM-CHG`, `ADU-LPB-INT`) |
| `nombre_zona` | `VARCHAR(150)` | `NOT NULL` | Nombre descriptivo del punto o recinto |
| `tipo_zona` | `tipo_zona_geocerca` | `NOT NULL` | Clasificación operativa que define reglas de detección en GPS y aduana |
| `ciudad_pais` | `VARCHAR(100)` | `NOT NULL` | Ubicación referencial (`Arica, Chile`, `El Alto, Bolivia`) |
| `categoria_operativa` | `VARCHAR(120)` | `NULL` | Subcategoría documental o tipo de recinto (terminal portuaria, complejo fronterizo, posta) |
| `latitud_centro` | `NUMERIC(9,6)` | `NOT NULL`, `CHECK (latitud_centro BETWEEN -90 AND 90)` | Latitud central en grados decimales |
| `longitud_centro` | `NUMERIC(9,6)` | `NOT NULL`, `CHECK (longitud_centro BETWEEN -180 AND 180)` | Longitud central en grados decimales |
| `radio_metros` | `NUMERIC(10,2)` | `NOT NULL`, `CHECK (radio_metros >= 50)` | Radio del perímetro circular de detección GPS |

### 1.5 `ruta`

**Objetivo:** catalogar los corredores logísticos bidireccionales Bolivia-Chile con su distancia de referencia y tarifa base comercial.

| Atributo | Tipo de dato | Restricciones | Propósito |
|---|---|---|---|
| `id_ruta` | `BIGINT` | `PRIMARY KEY`, identidad | Identificador único del corredor |
| `codigo` | `VARCHAR(30)` | `NOT NULL`, `UNIQUE` | Código del corredor (ejemplo: `R-ARI-LPB`, `R-LPB-ARI`) |
| `nombre` | `VARCHAR(180)` | `NOT NULL` | Nombre descriptivo del corredor |
| `distancia_km` | `NUMERIC(8,2)` | `NOT NULL`, `CHECK (distancia_km > 0)` | Distancia total de referencia del corredor en kilómetros |
| `tarifa_base_usd` | `NUMERIC(10,2)` | `NOT NULL`, `CHECK (tarifa_base_usd >= 0)` | Tarifa base sugerida para cotizaciones |

### 1.6 `ruta_geocerca`

**Objetivo:** relacionar en orden secuencial las geocercas que conforman cada corredor, evitando duplicar nombres o coordenadas JSON en `ruta`.

| Atributo | Tipo de dato | Restricciones | Propósito |
|---|---|---|---|
| `id_ruta` | `BIGINT` | `PRIMARY KEY (id_ruta, id_geocerca)`, `FOREIGN KEY -> ruta(id_ruta) ON DELETE CASCADE` | Corredor al que pertenece el nodo |
| `id_geocerca` | `BIGINT` | `PRIMARY KEY (id_ruta, id_geocerca)`, `FOREIGN KEY -> geocerca(id_geocerca) ON DELETE RESTRICT` | Geocerca integrante; `RESTRICT` impide borrar una geocerca usada por una ruta |
| `orden` | `INTEGER` | `NOT NULL`, `CHECK (orden >= 1)`, `UNIQUE (id_ruta, orden)` | Posición secuencial del nodo (`1` = origen, máximo = destino) |

### 1.7 `camion`

**Objetivo:** registrar las unidades de transporte pesado de la flota y su capacidad máxima de carga.

| Atributo | Tipo de dato | Restricciones | Propósito |
|---|---|---|---|
| `id_camion` | `BIGINT` | `PRIMARY KEY`, identidad | Identificador único del camión |
| `placa` | `VARCHAR(20)` | `NOT NULL`, `UNIQUE` | Matrícula vehicular única |
| `tipo_unidad` | `VARCHAR(120)` | `NOT NULL` | Tipo de carrocería y configuración (ejemplo: `Furgón seco · Volvo FH 460`) |
| `capacidad_kg` | `NUMERIC(10,2)` | `NOT NULL`, `CHECK (capacidad_kg > 0)` | Capacidad máxima útil para control de sobrepeso en viajes |
| `estado` | `estado_camion` | `NOT NULL`, `DEFAULT 'Disponible'` | Estado operativo (`Disponible`, `En Ruta`, `Mantenimiento`) |

### 1.8 `conductor`

**Objetivo:** registrar choferes habilitados para transporte internacional sin almacenar banderas de disponibilidad derivadas.

| Atributo | Tipo de dato | Restricciones | Propósito |
|---|---|---|---|
| `id_conductor` | `BIGINT` | `PRIMARY KEY`, identidad | Identificador único del conductor |
| `nombre_completo` | `VARCHAR(150)` | `NOT NULL` | Nombre y apellidos del conductor |
| `licencia` | `VARCHAR(60)` | `NOT NULL`, `UNIQUE` | Categoría y número de licencia habilitante |
| `telefono` | `VARCHAR(30)` | `NOT NULL` | Teléfono de contacto en ruta |
| `tipo_vinculacion` | `tipo_vinculacion` | `NOT NULL`, `DEFAULT 'Propio'` | Modalidad contractual (`Propio` o `Agregado`) |

### 1.9 `solicitud_servicio`

**Objetivo:** registrar pedidos comerciales y cotizaciones previas a la creación formal de una orden de envío.

| Atributo | Tipo de dato | Restricciones | Propósito |
|---|---|---|---|
| `id_solicitud` | `BIGINT` | `PRIMARY KEY`, identidad | Identificador único de la solicitud |
| `id_cliente` | `BIGINT` | `FOREIGN KEY -> cliente(id_cliente) ON DELETE RESTRICT`, `NOT NULL` | Empresa solicitante |
| `id_ruta` | `BIGINT` | `FOREIGN KEY -> ruta(id_ruta) ON DELETE RESTRICT`, `NOT NULL` | Corredor solicitado |
| `creado_por` | `BIGINT` | `FOREIGN KEY -> usuario(id_usuario) ON DELETE SET NULL`, `NULL` | Usuario (cliente u operador) que registró la solicitud |
| `codigo` | `VARCHAR(30)` | `NOT NULL`, `UNIQUE` | Código legible (ejemplo: `SOL-2026-001`) |
| `tipo_operacion` | `tipo_operacion` | `NOT NULL` | Sentido aduanero (`Importacion` o `Exportacion`) |
| `modalidad` | `modalidad_carga` | `NOT NULL` | Tipo de consolidación (`FCL` o `LCL`) |
| `peso_kg` | `NUMERIC(10,2)` | `NOT NULL`, `CHECK (peso_kg > 0)` | Peso bruto estimado en kilogramos |
| `cantidad_bultos` | `INTEGER` | `NOT NULL`, `CHECK (cantidad_bultos > 0)` | Cantidad declarada de bultos o pallets |
| `ppi_usd` | `NUMERIC(12,2)` | `NULL`, `CHECK (ppi_usd >= 0)` | Precio pactado con el cliente en USD (visible para cliente) |
| `pi_usd` | `NUMERIC(12,2)` | `NULL`, `CHECK (pi_usd >= 0)` | Costo interno estimado en USD (estrictamente oculto para el rol `cliente`) |
| `notas_acuerdo` | `TEXT` | `NULL` | Condiciones particulares del acuerdo comercial |
| `motivo_rechazo` | `TEXT` | `NULL` | Razón obligatoria cuando `estado = 'Rechazada'` |
| `estado` | `estado_solicitud` | `NOT NULL`, `DEFAULT 'Abierta'` | Ciclo de vida comercial |
| `fecha_creacion` | `TIMESTAMPTZ` | `NOT NULL`, `DEFAULT NOW()` | Fecha de registro |

### 1.10 `viaje`

**Objetivo:** representar un despacho vehicular concreto sobre un corredor, asignando camión, conductor y documentos de transporte internacional.

| Atributo | Tipo de dato | Restricciones | Propósito |
|---|---|---|---|
| `id_viaje` | `BIGINT` | `PRIMARY KEY`, identidad | Identificador único del viaje |
| `id_ruta` | `BIGINT` | `FOREIGN KEY -> ruta(id_ruta) ON DELETE RESTRICT`, `NOT NULL` | Corredor asignado al viaje |
| `id_camion` | `BIGINT` | `FOREIGN KEY -> camion(id_camion) ON DELETE RESTRICT`, `NOT NULL` | Unidad vehicular asignada |
| `id_conductor` | `BIGINT` | `FOREIGN KEY -> conductor(id_conductor) ON DELETE RESTRICT`, `NOT NULL` | Conductor asignado |
| `codigo` | `VARCHAR(30)` | `NOT NULL`, `UNIQUE` | Código corto operativo (ejemplo: `VJ-01`) |
| `modalidad` | `modalidad_carga` | `NOT NULL` | Define exclusividad (`FCL` = 1 envío; `LCL` = múltiples envíos `LCL` de la misma ruta) |
| `nro_crt` | `VARCHAR(60)` | `NOT NULL` | Carta de Porte Internacional por Carretera |
| `nro_mic_dta` | `VARCHAR(60)` | `NOT NULL` | Manifiesto Internacional de Carga / Declaración de Tránsito Aduanero |
| `fecha_salida` | `TIMESTAMPTZ` | `NOT NULL` | Fecha y hora programada o real de partida |
| `motivo_cancelacion` | `TEXT` | `NULL` | Motivo obligatorio si `estado = 'Cancelado'` |
| `estado` | `estado_viaje` | `NOT NULL`, `DEFAULT 'Programado'` | Estado del recorrido vehicular |

### 1.11 `envio`

**Objetivo:** representar la orden logística principal que recorre el flujo desde su registro hasta la entrega firmada, cuyo estado en tránsito se calcula automáticamente desde los eventos GPS, aduaneros y de almacén.

| Atributo | Tipo de dato | Restricciones | Propósito |
|---|---|---|---|
| `id_envio` | `BIGINT` | `PRIMARY KEY`, identidad | Identificador único del envío |
| `id_cliente` | `BIGINT` | `FOREIGN KEY -> cliente(id_cliente) ON DELETE RESTRICT`, `NOT NULL` | Empresa cliente propietaria de la carga |
| `id_solicitud` | `BIGINT` | `FOREIGN KEY -> solicitud_servicio(id_solicitud) ON DELETE SET NULL`, `UNIQUE`, `NULL` | Solicitud origen cuando se consolida desde comercial |
| `id_ruta` | `BIGINT` | `FOREIGN KEY -> ruta(id_ruta) ON DELETE RESTRICT`, `NOT NULL` | Corredor contratado (origen y destino provienen de `v_rutas_detalle`) |
| `id_viaje` | `BIGINT` | `FOREIGN KEY -> viaje(id_viaje) ON DELETE SET NULL`, `NULL` | Viaje asignado; `NULL` mientras espera programación o si fue pausado |
| `codigo_seguimiento` | `VARCHAR(30)` | `NOT NULL`, `UNIQUE` | Código público de seguimiento (ejemplo: `LGC-2026-0001`) |
| `tipo_operacion` | `tipo_operacion` | `NOT NULL` | `Importacion` o `Exportacion` |
| `modalidad` | `modalidad_carga` | `NOT NULL` | `FCL` o `LCL` |
| `peso_kg` | `NUMERIC(10,2)` | `NOT NULL`, `CHECK (peso_kg > 0)` | Peso bruto acordado en kilogramos |
| `cantidad_bultos` | `INTEGER` | `NOT NULL`, `CHECK (cantidad_bultos > 0)` | Cantidad acordada de bultos |
| `estado` | `estado_envio` | `NOT NULL`, `DEFAULT 'Registrado'` | Estado operativo vigente (actualizado por triggers GPS, aduana y almacén) |
| `estado_previo_pausa` | `estado_envio` | `NULL`, `CHECK (estado_previo_pausa IN ('Registrado', 'VerificadoOrigen'))` | Estado guardado al pausar antes de iniciar ruta para restaurarlo al reanudar |
| `fecha_creacion` | `TIMESTAMPTZ` | `NOT NULL`, `DEFAULT NOW()` | Fecha y hora de emisión de la orden |

### 1.12 `documento_envio`

**Objetivo:** indexar los archivos PDF o imágenes del expediente documental de un envío (contrato, documentación del cliente u otros respaldos).

| Atributo | Tipo de dato | Restricciones | Propósito |
|---|---|---|---|
| `id_documento` | `BIGINT` | `PRIMARY KEY`, identidad | Identificador único del documento |
| `id_envio` | `BIGINT` | `FOREIGN KEY -> envio(id_envio) ON DELETE CASCADE`, `NOT NULL` | Envío al que pertenece el expediente |
| `subido_por` | `BIGINT` | `FOREIGN KEY -> usuario(id_usuario) ON DELETE SET NULL`, `NULL` | Usuario que cargó el archivo |
| `tipo` | `tipo_documento_envio` | `NOT NULL` | Clasificación (`contrato`, `doc_cliente`, `otro`) |
| `nombre_archivo` | `VARCHAR(180)` | `NOT NULL` | Nombre legible mostrado en la interfaz |
| `ruta_archivo` | `VARCHAR(500)` | `NOT NULL` | Clave/ruta relativa en almacenamiento (`django-storages`) |
| `visible_cliente` | `BOOLEAN` | `NOT NULL`, `DEFAULT TRUE` | Controla visibilidad en el Portal Cliente |
| `fecha_subida` | `TIMESTAMPTZ` | `NOT NULL`, `DEFAULT NOW()` | Fecha y hora de carga |

### 1.13 `gasto_imprevisto`

**Objetivo:** registrar costos extraordinarios surgidos durante el transporte (estadías, demoras aduaneras, recargos) diferenciando cuáles se trasladan al cliente.

| Atributo | Tipo de dato | Restricciones | Propósito |
|---|---|---|---|
| `id_gasto` | `BIGINT` | `PRIMARY KEY`, identidad | Identificador único del gasto |
| `id_envio` | `BIGINT` | `FOREIGN KEY -> envio(id_envio) ON DELETE CASCADE`, `NOT NULL` | Envío al que se imputa el gasto |
| `registrado_por` | `BIGINT` | `FOREIGN KEY -> usuario(id_usuario) ON DELETE SET NULL`, `NULL` | Operador o administrador que declaró el gasto |
| `concepto` | `VARCHAR(200)` | `NOT NULL` | Descripción del gasto o imprevisto |
| `monto_usd` | `NUMERIC(12,2)` | `NOT NULL`, `CHECK (monto_usd > 0)` | Importe en dólares estadounidenses |
| `es_facturable_cliente` | `BOOLEAN` | `NOT NULL`, `DEFAULT FALSE` | `TRUE` suma al total facturado al cliente y exige `ruta_respaldo`; `FALSE` suma solo al costo interno |
| `ruta_respaldo` | `VARCHAR(500)` | `NULL` | Ruta relativa del comprobante adjunto (obligatoria si `es_facturable_cliente = TRUE`) |
| `fecha_hora` | `TIMESTAMPTZ` | `NOT NULL`, `DEFAULT NOW()` | Fecha y hora de registro |

### 1.14 `factura`

**Objetivo:** almacenar los valores base y el estado de cobro de la liquidación de cada envío, delegando los totales consolidados y márgenes a la vista `v_facturas_resumen`.

| Atributo | Tipo de dato | Restricciones | Propósito |
|---|---|---|---|
| `id_factura` | `BIGINT` | `PRIMARY KEY`, identidad | Identificador único de la factura |
| `id_envio` | `BIGINT` | `FOREIGN KEY -> envio(id_envio) ON DELETE RESTRICT`, `NOT NULL`, `UNIQUE` | Relación 1:1 con el envío liquidado |
| `emitida_por` | `BIGINT` | `FOREIGN KEY -> usuario(id_usuario) ON DELETE SET NULL`, `NULL` | Usuario que emitió o cerró la factura |
| `numero_factura` | `VARCHAR(40)` | `UNIQUE`, `NULL` | Numeración correlativa asignada al emitir (`FAC-2026-0001`) |
| `precio_acordado_usd` | `NUMERIC(12,2)` | `NOT NULL`, `CHECK (precio_acordado_usd >= 0)` | Tarifa base pactada con el cliente (PPI) |
| `costo_interno_base_usd` | `NUMERIC(12,2)` | `NOT NULL`, `CHECK (costo_interno_base_usd >= 0)` | Costo operativo base interno (PI), oculto para rol `cliente` |
| `estado_cobro` | `estado_cobro_factura` | `NOT NULL`, `DEFAULT 'Preliminar'` | Ciclo financiero (`Preliminar`, `Emitida`, `Pagada`, `Anulada`) |
| `referencia_pago` | `VARCHAR(120)` | `NULL` | Comprobante bancario o transferencia cuando está `Pagada` |
| `motivo_estado` | `TEXT` | `NULL` | Motivo obligatorio al anular o justificar cambios de estado |
| `fecha_emision` | `TIMESTAMPTZ` | `NULL` | Fecha de emisión definitiva (se fija al completar entrega POD) |

### 1.15 `tramite_aduanero`

**Objetivo:** controlar el despacho aduanero (DIM o DEX) de cada envío, su canal de aforo y el comprobante de levante.

| Atributo | Tipo de dato | Restricciones | Propósito |
|---|---|---|---|
| `id_tramite` | `BIGINT` | `PRIMARY KEY`, identidad | Identificador único del trámite |
| `id_envio` | `BIGINT` | `FOREIGN KEY -> envio(id_envio) ON DELETE CASCADE`, `NOT NULL`, `UNIQUE` | Envío al que corresponde el despacho |
| `aduana` | `VARCHAR(150)` | `NOT NULL` | Nombre de la frontera o recinto aduanero interior |
| `tipo_documento` | `tipo_documento_aduana` | `NOT NULL` | `DIM` (importación) o `DEX` (exportación) |
| `nro_documento` | `VARCHAR(60)` | `NOT NULL` | Número oficial de declaración aduanera |
| `canal` | `canal_aduana` | `NOT NULL`, `DEFAULT 'Pendiente'` | Semáforo asignado (`Pendiente`, `Verde`, `Amarillo`, `Rojo`) |
| `estado` | `estado_tramite_aduana` | `NOT NULL`, `DEFAULT 'En Transito Aduanero'` | Etapa aduanera vigente |
| `ruta_archivo` | `VARCHAR(500)` | `NULL` | Ruta del documento de levante (obligatoria al pasar a `Liberado / Levante`) |
| `observaciones` | `TEXT` | `NULL` | Notas de aforo documental o reconocimiento físico |
| `fecha_ingreso` | `TIMESTAMPTZ` | `NOT NULL`, `DEFAULT NOW()` | Inicio del trámite; base para calcular horas en trámite en vista |

### 1.16 `bahia_transito`

**Objetivo:** catalogar los espacios físicos de muelle en los almacenes CFS (`El Alto`, `Oruro`, `Santa Cruz`) y su estado de disponibilidad.

| Atributo | Tipo de dato | Restricciones | Propósito |
|---|---|---|---|
| `id_bahia` | `BIGINT` | `PRIMARY KEY`, identidad | Identificador único de la bahía |
| `recinto_cfs` | `VARCHAR(150)` | `NOT NULL` | Nombre del almacén o posta donde se ubica la bahía |
| `codigo_bahia` | `VARCHAR(30)` | `NOT NULL`, `UNIQUE (recinto_cfs, codigo_bahia)` | Código único dentro del recinto (`B-01`, `B-02`, `Q-01`) |
| `estado` | `estado_bahia` | `NOT NULL`, `DEFAULT 'Libre'` | Estado actual (`Libre`, `Ocupada`, `Cuarentena`) |

### 1.17 `movimiento_almacen`

**Objetivo:** registrar cada ingreso, salida a ruta o entrega final de carga en almacén, incluyendo verificación en báscula, precinto y comprobante de entrega.

| Atributo | Tipo de dato | Restricciones | Propósito |
|---|---|---|---|
| `id_movimiento` | `BIGINT` | `PRIMARY KEY`, identidad | Identificador único del movimiento |
| `id_envio` | `BIGINT` | `FOREIGN KEY -> envio(id_envio) ON DELETE RESTRICT`, `NOT NULL` | Envío manipulado en almacén |
| `id_bahia` | `BIGINT` | `FOREIGN KEY -> bahia_transito(id_bahia) ON DELETE RESTRICT`, `NULL` | Bahía asignada durante la operación |
| `registrado_por` | `BIGINT` | `FOREIGN KEY -> usuario(id_usuario) ON DELETE SET NULL`, `NULL` | Operador de almacén responsable |
| `tipo_movimiento` | `tipo_movimiento_almacen` | `NOT NULL` | `Check-in Origen`, `Salida a Ruta`, `Check-in Destino` o `Check-out POD` |
| `peso_bascula_kg` | `NUMERIC(10,2)` | `NULL`, `CHECK (peso_bascula_kg > 0)` | Peso verificado en báscula al ingreso |
| `bultos_recibidos` | `INTEGER` | `NULL`, `CHECK (bultos_recibidos > 0)` | Conteo físico de bultos al ingreso |
| `precinto_intacto` | `BOOLEAN` | `NULL` | Indica integridad física del precinto y embalaje |
| `ruta_comprobante_entrega` | `VARCHAR(500)` | `NULL` | Ruta del documento de entrega firmado en `Check-out POD` |
| `receptor_entrega` | `VARCHAR(150)` | `NULL` | Nombre y documento de quien recibe la mercadería |
| `observaciones` | `TEXT` | `NULL` | Detalle de anomalías o notas operativas |
| `fecha_hora` | `TIMESTAMPTZ` | `NOT NULL`, `DEFAULT NOW()` | Marca temporal del movimiento |

### 1.18 `punto_gps`

**Objetivo:** almacenar la serie histórica de posiciones telemétricas emitidas por cada viaje activo; su inserción dispara el cálculo de geocerca, progreso, desvío, cambios automáticos de estado y alertas.

| Atributo | Tipo de dato | Restricciones | Propósito |
|---|---|---|---|
| `id_punto` | `BIGINT` | `PRIMARY KEY`, identidad | Identificador secuencial de la lectura |
| `id_viaje` | `BIGINT` | `FOREIGN KEY -> viaje(id_viaje) ON DELETE CASCADE`, `NOT NULL` | Viaje que emite la telemetría |
| `id_geocerca` | `BIGINT` | `FOREIGN KEY -> geocerca(id_geocerca) ON DELETE SET NULL`, `NULL` | Geocerca detectada automáticamente por trigger Haversine (`NULL` en tramo libre) |
| `latitud` | `NUMERIC(9,6)` | `NOT NULL`, `CHECK (latitud BETWEEN -90 AND 90)` | Latitud reportada |
| `longitud` | `NUMERIC(9,6)` | `NOT NULL`, `CHECK (longitud BETWEEN -180 AND 180)` | Longitud reportada |
| `velocidad_kmh` | `NUMERIC(6,2)` | `NOT NULL`, `CHECK (velocidad_kmh >= 0)` | Velocidad instantánea en km/h |
| `progreso_ruta_pct` | `NUMERIC(5,2)` | `NULL`, `CHECK (progreso_ruta_pct BETWEEN 0 AND 100)` | Porcentaje de avance proyectado sobre la ruta (calculado por trigger) |
| `desvio_km` | `NUMERIC(8,2)` | `NULL`, `CHECK (desvio_km >= 0)` | Distancia perpendicular al eje del corredor en km (calculada por trigger) |
| `marca_tiempo` | `TIMESTAMPTZ` | `NOT NULL`, `DEFAULT NOW()` | Instante de recepción del punto |

### 1.19 `hito_seguimiento`

**Objetivo:** construir la línea de tiempo cronológica de eventos automáticos (GPS, aduana, almacén, transporte) y notas manuales de cada envío.

| Atributo | Tipo de dato | Restricciones | Propósito |
|---|---|---|---|
| `id_hito` | `BIGINT` | `PRIMARY KEY`, identidad | Identificador del evento |
| `id_envio` | `BIGINT` | `FOREIGN KEY -> envio(id_envio) ON DELETE CASCADE`, `NOT NULL` | Envío asociado |
| `id_usuario` | `BIGINT` | `FOREIGN KEY -> usuario(id_usuario) ON DELETE SET NULL`, `NULL` | Autor humano; `NULL` cuando `origen_hito = 'Automatico'` |
| `modulo` | `modulo_hito` | `NOT NULL` | Módulo generador (`Comercial`, `Transporte`, `GPS`, `Aduanas`, `Almacen`, `Finanzas`) |
| `origen_hito` | `origen_hito` | `NOT NULL`, `DEFAULT 'Automatico'` | Distingue eventos de triggers (`Automatico`) de observaciones del operador (`Manual`) |
| `descripcion` | `TEXT` | `NOT NULL` | Texto descriptivo del acontecimiento |
| `visible_cliente` | `BOOLEAN` | `NOT NULL`, `DEFAULT TRUE` | Permite ocultar notas internas en el Portal Cliente |
| `fecha_hora` | `TIMESTAMPTZ` | `NOT NULL`, `DEFAULT NOW()` | Fecha y hora del hito |

### 1.20 `alerta`

**Objetivo:** centralizar incidentes operativos críticos detectados automáticamente por GPS, aduana o almacén para su atención y cierre auditado en el Tablero.

| Atributo | Tipo de dato | Restricciones | Propósito |
|---|---|---|---|
| `id_alerta` | `BIGINT` | `PRIMARY KEY`, identidad | Identificador único de la alerta |
| `id_envio` | `BIGINT` | `FOREIGN KEY -> envio(id_envio) ON DELETE CASCADE`, `NULL` | Envío involucrado (si aplica) |
| `id_viaje` | `BIGINT` | `FOREIGN KEY -> viaje(id_viaje) ON DELETE CASCADE`, `NULL` | Viaje involucrado (si aplica) |
| `resuelta_por` | `BIGINT` | `FOREIGN KEY -> usuario(id_usuario) ON DELETE SET NULL`, `NULL` | Usuario que resolvió la alerta |
| `tipo_alerta` | `tipo_alerta` | `NOT NULL` | Categoría del incidente (`DemoraAduana`, `DetencionProlongada`, `BloqueoVial`, `CuarentenaAlmacen`) |
| `severidad` | `severidad_alerta` | `NOT NULL` | Prioridad (`Baja`, `Media`, `Alta`) |
| `titulo` | `VARCHAR(180)` | `NOT NULL` | Encabezado corto mostrado en el Tablero |
| `mensaje` | `TEXT` | `NOT NULL` | Detalle técnico del incidente |
| `latitud` | `NUMERIC(9,6)` | `NULL` | Coordenada opcional para centrar el mapa al seleccionar la alerta |
| `longitud` | `NUMERIC(9,6)` | `NULL` | Coordenada opcional para centrar el mapa |
| `resuelta` | `BOOLEAN` | `NOT NULL`, `DEFAULT FALSE` | Estado de atención |
| `motivo_resolucion` | `TEXT` | `NULL` | Justificación obligatoria al marcar `resuelta = TRUE` |
| `resuelta_en` | `TIMESTAMPTZ` | `NULL` | Fecha y hora de cierre |
| `fecha_hora` | `TIMESTAMPTZ` | `NOT NULL`, `DEFAULT NOW()` | Fecha y hora de creación |

---

## 2. Diccionario de vistas (`VIEW`)

Las vistas eliminan joins repetitivos en Django y evitan almacenar columnas calculadas en tablas. Se declaran como modelos de solo lectura mediante `django-pgviews-redux`.

### 2.1 `v_rutas_detalle`

- **Objetivo:** entregar cada corredor con su origen, destino, secuencia de códigos y arreglo JSON de coordenadas listo para MapLibre y el selector bidireccional de rutas.
- **Tablas consultadas:** `ruta` `LEFT JOIN` `ruta_geocerca` `JOIN` `geocerca`.
- **Operaciones realizadas:**
  - `FIRST_VALUE` / subconsulta ordenada por `orden ASC` para `origen` y `orden DESC` para `destino`.
  - `COUNT(rg.id_geocerca)` para `cantidad_nodos`.
  - `ARRAY_AGG(g.codigo ORDER BY rg.orden)` para `nodos_codigos`.
  - `JSONB_AGG(jsonb_build_object('codigo', g.codigo, 'nombre', g.nombre_zona, 'tipo', g.tipo_zona, 'lat', g.latitud_centro, 'lng', g.longitud_centro) ORDER BY rg.orden)` para `puntos_ruta_json`.
- **Columnas expuestas:** `id_ruta`, `codigo`, `nombre`, `origen`, `destino`, `distancia_km`, `tarifa_base_usd`, `cantidad_nodos`, `nodos_codigos`, `puntos_ruta_json`.

### 2.2 `v_conductores_disponibilidad`

- **Objetivo:** derivar la disponibilidad real de cada conductor sin mantener columnas booleanas manuales en `conductor`.
- **Tablas consultadas:** `conductor`, `viaje`.
- **Operaciones realizadas:**
  - `EXISTS (SELECT 1 FROM viaje v WHERE v.id_conductor = c.id_conductor AND v.estado = 'En Ruta')` -> `en_ruta`.
  - `EXISTS (SELECT 1 FROM viaje v WHERE v.id_conductor = c.id_conductor AND v.estado = 'Programado')` -> `en_programado`.
  - `NOT en_ruta AND NOT en_programado` -> `disponible`.
- **Columnas expuestas:** `id_conductor`, `nombre_completo`, `licencia`, `telefono`, `tipo_vinculacion`, `en_ruta`, `en_programado`, `disponible`.

### 2.3 `v_viajes_resumen`

- **Objetivo:** consolidar información de flota, ocupación vehicular y última telemetría GPS para las vistas de Tablero, Viajes y Simulador GPS.
- **Tablas y vistas consultadas:** `viaje`, `v_rutas_detalle`, `camion`, `conductor`, `envio`, `punto_gps`, `geocerca`.
- **Operaciones realizadas:**
  - `COALESCE(SUM(e.peso_kg), 0)` -> `carga_kg` y `COUNT(e.id_envio)` -> `cantidad_envios`.
  - `ROUND((carga_kg / NULLIF(cam.capacidad_kg, 0)) * 100, 1)` -> `porcentaje_capacidad`.
  - `LEFT JOIN LATERAL (SELECT p.*, g.codigo AS geocerca_codigo, g.nombre_zona AS geocerca_nombre FROM punto_gps p LEFT JOIN geocerca g ON g.id_geocerca = p.id_geocerca WHERE p.id_viaje = v.id_viaje ORDER BY p.marca_tiempo DESC LIMIT 1)` para última posición, velocidad, progreso, desvío y geocerca vigente.
  - Cálculo de `eta_horas = CASE WHEN velocidad_kmh > 0 THEN ROUND((distancia_km * (1 - COALESCE(progreso_ruta_pct, 0) / 100.0)) / velocidad_kmh, 1) ELSE NULL END`.
- **Columnas expuestas:** `id_viaje`, `codigo`, `estado`, `modalidad`, `nro_crt`, `nro_mic_dta`, `fecha_salida`, `id_ruta`, `ruta_codigo`, `ruta_nombre`, `id_camion`, `camion_placa`, `capacidad_kg`, `id_conductor`, `conductor_nombre`, `carga_kg`, `cantidad_envios`, `porcentaje_capacidad`, `ultima_latitud`, `ultima_longitud`, `ultima_velocidad_kmh`, `progreso_ruta_pct`, `desvio_km`, `eta_horas`, `geocerca_actual_codigo`, `geocerca_actual_nombre`, `ultima_marca_tiempo`.

### 2.4 `v_facturas_resumen`

- **Objetivo:** calcular al vuelo todos los totales financieros e internos de cada envío a partir de `factura` y `gasto_imprevisto`.
- **Tablas consultadas:** `factura`, `gasto_imprevisto`, `envio`, `cliente`.
- **Operaciones realizadas:**
  - `COALESCE(SUM(g.monto_usd) FILTER (WHERE g.es_facturable_cliente), 0)` -> `total_imprevistos_facturables_usd`.
  - `COALESCE(SUM(g.monto_usd) FILTER (WHERE NOT g.es_facturable_cliente), 0)` -> `total_gastos_internos_usd`.
  - `precio_acordado_usd + total_imprevistos_facturables_usd` -> `total_final_usd`.
  - `costo_interno_base_usd + total_gastos_internos_usd` -> `costo_interno_total_usd`.
  - `total_final_usd - costo_interno_total_usd` -> `margen_neto_usd`.
- **Columnas expuestas:** `id_factura`, `id_envio`, `codigo_seguimiento`, `id_cliente`, `numero_factura`, `estado_cobro`, `precio_acordado_usd`, `total_imprevistos_facturables_usd`, `total_final_usd`, `costo_interno_base_usd`, `total_gastos_internos_usd`, `costo_interno_total_usd`, `margen_neto_usd`, `referencia_pago`, `motivo_estado`, `fecha_emision`.

### 2.5 `v_envios_resumen`

- **Objetivo:** servir la tabla operativa de Órdenes de Envío con origen, destino, viaje, estado aduanero y horas en trámite sin duplicar atributos en `envio`.
- **Tablas y vistas consultadas:** `envio`, `cliente`, `v_rutas_detalle`, `viaje`, `tramite_aduanero`, `v_facturas_resumen`.
- **Operaciones realizadas:**
  - Joins hacia `cliente`, `v_rutas_detalle` y `viaje` (`LEFT JOIN`).
  - Cálculo de `horas_en_tramite = CASE WHEN ta.id_tramite IS NOT NULL THEN ROUND(EXTRACT(EPOCH FROM (NOW() - ta.fecha_ingreso)) / 3600.0, 1) ELSE NULL END`.
- **Columnas expuestas:** `id_envio`, `codigo_seguimiento`, `id_cliente`, `cliente_nombre`, `id_ruta`, `ruta_codigo`, `origen`, `destino`, `id_viaje`, `viaje_codigo`, `tipo_operacion`, `modalidad`, `peso_kg`, `cantidad_bultos`, `estado`, `estado_previo_pausa`, `canal_aduana`, `estado_tramite_aduana`, `horas_en_tramite`, `estado_cobro`, `total_final_usd`, `fecha_creacion`.

### 2.6 `v_almacen_bahias`

- **Objetivo:** alimentar la grilla visual de bahías CFS mostrando qué envío ocupa cada bahía, su resumen de carga, si tiene levante aduanero y el motivo de cuarentena.
- **Tablas consultadas:** `bahia_transito`, `movimiento_almacen`, `envio`, `cliente`, `tramite_aduanero`.
- **Operaciones realizadas:**
  - `LEFT JOIN LATERAL` al último `movimiento_almacen` de cada bahía cuando `bahia_transito.estado <> 'Libre'`.
  - Evaluación de `levantado = (ta.estado = 'Liberado / Levante')` para habilitar o bloquear el botón de entrega final.
- **Columnas expuestas:** `id_bahia`, `recinto_cfs`, `codigo_bahia`, `estado`, `id_envio`, `codigo_seguimiento`, `envio_estado`, `cliente_nombre`, `peso_kg`, `cantidad_bultos`, `tramite_aduana_estado`, `levantado`, `motivo_cuarentena`, `ultimo_movimiento_en`.

### 2.7 `v_almacen_colas`

- **Objetivo:** listar automáticamente los envíos pendientes de recepción física en origen (`Registrado`) y pendientes de ingreso en destino (`EnTransito` al arribar o `LiberadoAduana` sin bahía ocupada).
- **Tablas y vistas consultadas:** `v_envios_resumen`, `movimiento_almacen`.
- **Operaciones realizadas:**
  - Filtra envíos en `Registrado` (etapa `'origen'`) y envíos en `LiberadoAduana` o `EnTransito` con último punto GPS en geocerca de almacén destino sin movimiento `Check-in Destino` (etapa `'destino'`).
- **Columnas expuestas:** `etapa_cola`, `id_envio`, `codigo_seguimiento`, `cliente_nombre`, `ruta_codigo`, `destino`, `peso_kg`, `cantidad_bultos`, `estado`, `canal_aduana`.

### 2.8 `v_tablero_kpis`

- **Objetivo:** entregar en una sola consulta los 4 KPIs operativos y los 4 KPIs financieros del Tablero (el serializer de Django oculta el bloque financiero si el rol no es `admin` ni `gerente`).
- **Tablas y vistas consultadas:** `envio`, `v_facturas_resumen`, `alerta`.
- **Operaciones realizadas:**
  - Conteos condicionales `COUNT(*) FILTER (WHERE estado = ...)` para `en_transito`, `retenidos_aduana`, `almacen_cuarentena`, `entregados_pod`.
  - Sumatorias `COALESCE(SUM(...), 0)` sobre `v_facturas_resumen` filtrando `estado_cobro IN ('Emitida', 'Pagada')` (excluyendo `Preliminar` y `Anulada`) para `facturado_total_usd`, `imprevistos_facturables_usd`, `costos_internos_usd` y `margen_neto_usd`.
  - Conteo de `alertas_activas` donde `resuelta = FALSE`.
- **Columnas expuestas:** `en_transito`, `retenidos_aduana`, `almacen_cuarentena`, `entregados_pod`, `facturado_total_usd`, `imprevistos_facturables_usd`, `costos_internos_usd`, `margen_neto_usd`, `alertas_activas`.

### 2.9 `v_cliente_envios`

- **Objetivo:** proveer una capa de aislamiento a nivel de base de datos para el Portal Cliente, garantizando que nunca se expongan costos internos (`pi_usd`, `costo_interno_*`, `margen_neto_usd`).
- **Tablas y vistas consultadas:** `v_envios_resumen`, `v_facturas_resumen`, `movimiento_almacen`.
- **Operaciones realizadas:**
  - Proyecta únicamente campos comerciales visibles (`precio_acordado_usd`, `total_imprevistos_facturables_usd`, `total_final_usd`, `estado_cobro`, `numero_factura`) y datos de entrega POD (`entregado`, `receptor_entrega`, `fecha_entrega`).
- **Columnas expuestas:** `id_envio`, `id_cliente`, `codigo_seguimiento`, `ruta_codigo`, `origen`, `destino`, `tipo_operacion`, `modalidad`, `peso_kg`, `cantidad_bultos`, `estado`, `canal_aduana`, `estado_tramite_aduana`, `numero_factura`, `estado_cobro`, `precio_acordado_usd`, `total_imprevistos_facturables_usd`, `total_final_usd`, `entregado`, `receptor_entrega`, `fecha_entrega`, `fecha_creacion`.

---

## 3. Funciones, procedimientos y triggers PL/pgSQL

Toda lógica que genera códigos visibles, garantiza invariantes del negocio o procesa telemetría GPS vive en PostgreSQL. Las funciones y secuencias se declaran en `/backend/logicorp/models/functions/` y los triggers en `/backend/logicorp/models/triggers/` mediante `django-pgtrigger`.

### 3.1 Secuencias, funciones y procedimiento almacenado

1. **Secuencias de códigos:** `seq_codigo_solicitud`, `seq_codigo_envio`, `seq_codigo_viaje` y `seq_numero_factura`.
2. **`fn_generar_codigo_anual(p_prefijo TEXT, p_secuencia TEXT, p_ancho INTEGER DEFAULT 4) RETURNS TEXT`:** devuelve códigos correlativos anuales en hora de `America/La_Paz` (`SOL-YYYY-NNN`, `LGC-YYYY-NNNN`, `FAC-YYYY-NNNN`).
3. **`fn_generar_codigo_viaje() RETURNS TEXT`:** devuelve códigos cortos de despacho (`VJ-01`, `VJ-02`, ...).
4. **`sp_sincronizar_secuencias_codigos()` (`PROCEDURE`):** alinea las 4 secuencias con el máximo correlativo presente en `solicitud_servicio`, `envio`, `viaje` y `factura` después de cargas masivas o `seed_db`.
5. **`fn_distancia_haversine_km(lat1 NUMERIC, lng1 NUMERIC, lat2 NUMERIC, lng2 NUMERIC) RETURNS NUMERIC`** (`IMMUTABLE`): calcula la distancia ortodrómica en kilómetros sobre la esfera terrestre (radio `6371 km`).
6. **`fn_proyectar_en_ruta(p_id_ruta BIGINT, p_lat NUMERIC, p_lng NUMERIC) RETURNS TABLE (progreso_pct NUMERIC, desvio_km NUMERIC)`** (`STABLE`): proyecta una lectura GPS sobre los tramos ordenados de `ruta_geocerca` JOIN `geocerca` y retorna el avance (`0..100`) y la distancia mínima al corredor en kilómetros.

### 3.2 Especificación de triggers (27 en total)

| Trigger (`pgtrigger`) | Tabla | Momento y evento | Condición de ejecución | Objetivo y efecto |
|---|---|---|---|---|
| `solicitud_generar_codigo` | `solicitud_servicio` | `BEFORE INSERT` | `codigo` nulo o vacío | Asigna `fn_generar_codigo_anual('SOL', 'seq_codigo_solicitud', 3)`. |
| `envio_generar_codigo` | `envio` | `BEFORE INSERT` | `codigo_seguimiento` nulo o vacío | Asigna `fn_generar_codigo_anual('LGC', 'seq_codigo_envio', 4)`. |
| `viaje_generar_codigo` | `viaje` | `BEFORE INSERT` | `codigo` nulo o vacío | Asigna `fn_generar_codigo_viaje()`. |
| `factura_generar_numero` | `factura` | `BEFORE INSERT OR UPDATE` | `estado_cobro IN ('Emitida', 'Pagada')` | Asigna `fn_generar_codigo_anual('FAC', 'seq_numero_factura', 4)` si falta `numero_factura` y fija `fecha_emision = NOW()` si es nula. |
| `punto_gps_detectar_geocerca` | `punto_gps` | `BEFORE INSERT` | En cada lectura GPS | Busca la geocerca más cercana con `fn_distancia_haversine_km * 1000 <= radio_metros`, asigna `NEW.id_geocerca` y calcula `progreso_ruta_pct` y `desvio_km` con `fn_proyectar_en_ruta`. |
| `punto_gps_procesar_telemetria` | `punto_gps` | `AFTER INSERT` | Viaje en `'En Ruta'` | 1) Detecta entrada/salida de geocerca respecto al punto previo e inserta hitos `GPS`. 2) Al entrar a `Frontera` o `ADU-%`, cambia `envio` a `EnAduana` y crea o actualiza `tramite_aduanero` (`DIM`/`DEX`). 3) Al entrar al `Almacen` destino del corredor, inserta hito de arribo. 4) Si `velocidad_kmh = 0` durante `>= 30 min`, crea `alerta('DetencionProlongada', 'Alta')`. 5) Si `desvio_km >= 15`, crea `alerta('BloqueoVial', 'Alta')`. |
| `solicitud_validar_consolidacion` | `solicitud_servicio` | `BEFORE INSERT OR UPDATE` | Alta o cambio de estado | Bloquea solicitudes de clientes en `'Baja'`, impide que un usuario `cliente` cree solicitudes si su empresa está `'Pausado'`, impide consolidar si `cliente.estado <> 'Activo'` y exige `motivo_rechazo` al rechazar. |
| `envio_validar_reglas` | `envio` | `BEFORE INSERT OR UPDATE` | Alta o cambio de `id_viaje`, `peso_kg`, `estado` | 1) En `INSERT`, exige `cliente.estado = 'Activo'`. 2) Al asignar viaje o cambiar peso, valida viaje `'Programado'`, coincidencia de ruta, exclusividad `FCL`/`LCL` y `SUM(peso_kg) <= camion.capacidad_kg`. 3) Al pausar (`EnPausa`), exige estado previo `Registrado` o `VerificadoOrigen`, guarda `estado_previo_pausa` y limpia `id_viaje`. |
| `viaje_sincronizar_flota_envios` | `viaje` | `AFTER UPDATE OF estado` | `OLD.estado IS DISTINCT FROM NEW.estado` | 1) `Programado -> En Ruta`: marca camión `En Ruta`, envíos a `EnTransito`, libera bahías de origen (`Salida a Ruta`), inserta primer `punto_gps` en el nodo origen con `LEAST(fecha_salida, NOW())` y registra hitos `Transporte`. 2) `En Ruta -> Finalizado`: libera camión a `Disponible`. 3) `Programado -> Cancelado`: exige `motivo_cancelacion` y desvincula envíos (`id_viaje = NULL`). |
| `camion_bloquear_en_ruta` | `camion` | `BEFORE UPDATE OR DELETE` | `OLD.estado = 'En Ruta'` (salvo transición interna de viaje) | Impide editar o eliminar una unidad mientras tiene un viaje en curso. |
| `conductor_bloquear_en_ruta` | `conductor` | `BEFORE UPDATE OR DELETE` | Existe viaje `En Ruta` del conductor | Impide editar o eliminar al conductor mientras conduce un viaje activo. |
| `tramite_aduanero_validar` | `tramite_aduanero` | `BEFORE INSERT OR UPDATE` | `NEW.estado = 'Liberado / Levante'` | Exige `ruta_archivo` no vacío para registrar el levante. |
| `tramite_aduanero_sincronizar` | `tramite_aduanero` | `AFTER INSERT OR UPDATE` | Cambio en `canal` o `estado` | Sincroniza `envio.estado` (`RetenidoAduana`, `LiberadoAduana` o `EnAduana`), inserta hito `Aduanas` y genera `alerta('DemoraAduana', 'Alta')` en canal `Rojo` sin duplicar alertas abiertas. |
| `movimiento_almacen_validar` | `movimiento_almacen` | `BEFORE INSERT` | `Check-in Origen`, `Check-in Destino`, `Check-out POD` | En check-in exige bahía `'Libre'`, `peso_bascula_kg`, `bultos_recibidos` y `precinto_intacto`. En `Check-out POD` exige `receptor_entrega`, `ruta_comprobante_entrega` y trámite en `'Liberado / Levante'`. |
| `movimiento_almacen_aplicar` | `movimiento_almacen` | `AFTER INSERT` | Según `tipo_movimiento` | En check-in valida tolerancia de peso `<= 2%`, bultos exactos y precinto intacto: deriva a `Cuarentena` + `alerta('CuarentenaAlmacen', 'Alta')` si hay anomalía, o marca bahía `Ocupada` y envío en `VerificadoOrigen`/`EnAlmacen`. En `Check-out POD` libera bahía, marca `EntregadoPOD` y emite la factura preliminar. |
| `gasto_validar_respaldo` | `gasto_imprevisto` | `BEFORE INSERT OR UPDATE OR DELETE` | Siempre | Bloquea cambios si la factura está `Pagada` o `Anulada`; exige `ruta_respaldo` cuando `es_facturable_cliente = TRUE`. |
| `auditoria_<entidad>` (11 triggers) | `cliente`, `usuario`, `geocerca`, `ruta`, `camion`, `conductor`, `solicitud_servicio`, `viaje`, `envio`, `factura`, `alerta` | `AFTER INSERT OR UPDATE OR DELETE` | Siempre en las 11 tablas auditadas | Registra en `registro_auditoria` leyendo `logicorp.usuario_id` y `logicorp.motivo` de la transacción (`AuditoriaContextMiddleware` / `contexto_auditoria`). |

---

## 4. Dominios enumerados (`TextChoices`)

Todos los dominios cerrados se declaran en `/backend/logicorp/models/enums.py` como subclases de `models.TextChoices` y se aplican como `CharField(choices=...)` en las tablas físicas.

| Tipo ENUM | Objetivo | Valores permitidos |
|---|---|---|
| `rol_usuario` | Perfil de autorización de cuentas | `admin`, `operador_interno`, `operador_almacen`, `gerente`, `cliente` |
| `estado_cliente` | Control comercial de cartera | `Activo`, `Pausado`, `Baja` |
| `tipo_operacion` | Sentido del comercio exterior | `Importacion`, `Exportacion` |
| `modalidad_carga` | Régimen de consolidación vehicular | `FCL`, `LCL` |
| `estado_solicitud` | Ciclo de acuerdos previos | `Abierta`, `Cotizada`, `Consolidada`, `Rechazada` |
| `estado_envio` | Máquina de estados de la orden logística | `Registrado`, `VerificadoOrigen`, `EnPausa`, `EnTransito`, `EnAduana`, `RetenidoAduana`, `LiberadoAduana`, `EnAlmacen`, `Cuarentena`, `EntregadoPOD`, `Cancelado` |
| `estado_camion` | Disponibilidad de flota | `Disponible`, `En Ruta`, `Mantenimiento` |
| `tipo_vinculacion` | Relación laboral del conductor | `Propio`, `Agregado` |
| `estado_viaje` | Ciclo de vida del viaje | `Programado`, `En Ruta`, `Finalizado`, `Cancelado` |
| `tipo_zona_geocerca` | Clasificación geográfica de nodos | `Puerto`, `Frontera`, `Almacen`, `Control` |
| `tipo_documento_aduana` | Tipo de declaración aduanera | `DIM`, `DEX` |
| `canal_aduana` | Semáforo de aforo aduanero | `Pendiente`, `Verde`, `Amarillo`, `Rojo` |
| `estado_tramite_aduana` | Etapa del despacho aduanero | `En Transito Aduanero`, `En Recinto`, `Observado`, `Liberado / Levante` |
| `tipo_documento_envio` | Categoría de adjuntos del expediente | `contrato`, `doc_cliente`, `otro` |
| `estado_cobro_factura` | Ciclo financiero de la liquidación | `Preliminar`, `Emitida`, `Pagada`, `Anulada` |
| `estado_bahia` | Disponibilidad física de muelle CFS | `Libre`, `Ocupada`, `Cuarentena` |
| `tipo_movimiento_almacen` | Operación física en almacén | `Check-in Origen`, `Salida a Ruta`, `Check-in Destino`, `Check-out POD` |
| `modulo_hito` | Origen funcional de un hito | `Comercial`, `Transporte`, `GPS`, `Aduanas`, `Almacen`, `Finanzas` |
| `origen_hito` | Distinción entre evento automático y manual | `Automatico`, `Manual` |
| `tipo_alerta` | Categoría de incidente operativo | `DemoraAduana`, `DetencionProlongada`, `BloqueoVial`, `CuarentenaAlmacen` |
| `severidad_alerta` | Nivel de criticidad de la alerta | `Baja`, `Media`, `Alta` |

---

## 5. Implementación en `/backend` (Django 5.2 + `uv`)

### 5.1 Dependencias y entorno (`pyproject.toml` + `uv`)

El proyecto en `/backend` se gestiona con **`uv`** sobre Python 3.11:

- `django==5.2.20`
- `djangorestframework==3.18.3`
- `djangorestframework-simplejwt==5.5.1`
- `django-cors-headers==4.9.0`
- `psycopg[binary]==3.3.9`
- `django-pgtrigger==4.17.0`
- `django-pgviews-redux==1.3.0`
- `django-storages[s3]==1.14.6`
- `python-dotenv==1.2.4`

### 5.2 Organización de la capa de datos

La app `logicorp` separa cada definición en archivos individuales y los reexporta desde `logicorp/models/__init__.py`:

```text
backend/
├── config/
│   ├── settings.py          # PostgreSQL (.env), STORAGES híbrido, DRF, SimpleJWT, CORS
│   └── urls.py              # Solo admin/ hasta implementar vistas API
├── logicorp/
│   ├── apps.py              # CombinedPGAutodetector (pgtrigger + django-pgviews)
│   ├── middleware.py        # AuditoriaContextMiddleware y contexto_auditoria()
│   ├── storage.py           # Validación 5 MB / magic bytes y rutas UUIDv4
│   ├── migrations/
│   │   ├── 0001_funciones_y_secuencias.py
│   │   └── 0002_modelos_y_triggers.py
│   └── models/
│       ├── __init__.py      # Punto único de importación
│       ├── enums.py         # 21 TextChoices
│       ├── functions/       # 6 archivos (secuencias, códigos, Haversine, proyección)
│       ├── tables/          # 20 archivos (1 modelo físico por archivo)
│       ├── triggers/        # 17 archivos (16 triggers + fábrica de auditoría)
│       └── views/           # 9 archivos (ReadOnlyView con dependencies)
└── seed/
    ├── management/commands/seed.py
    └── scripts/
        ├── catalogos.py
        ├── operaciones.py
        ├── usuarios.py
        └── verificador.py
```

### 5.3 Configuración de base de datos, vistas y triggers

- **PostgreSQL (`config/settings.py`):** lee `.env` con `python-dotenv`. Por defecto usa PostgreSQL local (`DB_HOST=127.0.0.1`, `DB_PORT=5432`, `DB_SSLMODE=disable`, `DB_CONN_MAX_AGE=0`, `DISABLE_SERVER_SIDE_CURSORS=True` cuando `DB_CONN_MAX_AGE == 0`).
- **Autodetector combinado (`logicorp/apps.py`):** une `pgtrigger.migrations.MigrationAutodetectorMixin` con `PGViewsAutodetector` para que `makemigrations` y `migrate` detecten triggers y vistas en conjunto sin advertencias.
- **Vistas (`django-pgviews-redux`):** cada vista hereda de `django_pgviews.view.ReadOnlyView` (`managed = False`), declara `sql` y `dependencies` (`["logicorp.Vista..."]`) y se sincroniza tras migrar con `uv run python manage.py sync_pgviews --force`.
- **Triggers y funciones (`django-pgtrigger` + `RunSQL`):** `0001_funciones_y_secuencias.py` instala las secuencias, funciones y `sp_sincronizar_secuencias_codigos()`; `0002_modelos_y_triggers.py` crea las 20 tablas, constraints, índices y 27 triggers.
- **Contexto de auditoría (`logicorp/middleware.py`):** `AuditoriaContextMiddleware` envuelve solicitudes de escritura autenticadas en `transaction.atomic()` y fija `SET LOCAL logicorp.usuario_id` y `SET LOCAL logicorp.motivo`. Para scripts y seeds está disponible el gestor de contexto `contexto_auditoria(usuario_id, motivo)`.
- **Semilla de datos (`seed`):** `uv run python manage.py seed` (idempotente; admite `--reset`, `--solo-usuarios` y `--clave`) carga catálogos, usuarios y operaciones cubriendo todos los estados y casos, ejecuta `CALL sp_sincronizar_secuencias_codigos()` y valida invariantes, cobertura de enumerados y vistas con `verificador.py`.

### 5.4 Flujo local y despliegue en Supabase

| Entorno | Conexión | Comandos |
|---|---|---|
| PostgreSQL local | Puerto `5432`, `DB_SSLMODE=disable`, `STORAGE_BACKEND=local` | `createdb logicorp && uv run python manage.py migrate && uv run python manage.py sync_pgviews --force && uv run python manage.py seed` |
| Supabase (producción) | **Migraciones:** Direct Connection (`db.<ref>.supabase.co:5432`, `DB_SSLMODE=require`). **Runtime API:** Transaction Pooler (`pooler.supabase.com:6543`, `DB_CONN_MAX_AGE=0`), `STORAGE_BACKEND=supabase` | Ejecutar `migrate` y `sync_pgviews --force` contra la conexión directa en despliegue y servir tráfico mediante el pooler. |
