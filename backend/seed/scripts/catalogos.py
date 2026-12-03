"""
Carga de catálogos maestros de LogiCorp:
- 21 geocercas del corredor Bolivia-Chile
- 10 rutas bidireccionales (importación y exportación) con nodos ordenados
- 10 empresas clientes
- 7 usuarios de sistema (5 roles, contraseñas hasheadas)
- 7 camiones de flota
- 6 conductores
- 7 bahías de almacén CFS (El Alto, Oruro, Santa Cruz)
"""

from decimal import Decimal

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
from seed.scripts.usuarios import poblar_usuarios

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

CLIENTES_DATA = [
    ("andina", "Andina Import S.R.L.", "1028459021", "+591 71234567", "logistica@andinaimport.bo", "Av. 6 de Marzo #420, El Alto"),
    ("distsur", "Distribuidora Sur Ltda.", "2045198014", "+591 72348910", "operaciones@distsur.bo", "Av. Circunvalación #115, Oruro"),
    ("altiplano", "Altiplano Textil S.A.", "3019842019", "+591 76543210", "comex@altiplanotextil.bo", "Zona Senkata Km 8, El Alto"),
    ("agrooriente", "AgroOriente S.R.L.", "4098123011", "+591 78112233", "export@agrooriente.bo", "Parque Industrial Mz. 14, Santa Cruz"),
    ("pacifico", "Importadora Pacífico Norte S.A.", "76412980-4", "+56 9 8412 5530", "despachos@pacificonorte.cl", "Av. Máximo Lira #810, Arica"),
    ("ferreind", "Ferretería Industrial Cochabamba Ltda.", "5120934018", "+591 70741288", "compras@ferreindcbba.bo", "Av. Blanco Galindo Km 6, Cochabamba"),
    ("minera", "Minera Cordillera Blanca S.R.L.", "1890345022", "+591 71894510", "logistica@cordillerablanca.bo", "Zona Norte Av. 6 de Agosto #940, Oruro"),
    ("quimica", "Química del Valle S.A.", "6234871015", "+591 72219044", "supply@quimicaval.bo", "Av. Petrolera Km 5, Cochabamba"),
    ("electroandes", "ElectroAndes Distribuciones S.R.L.", "3345109027", "+591 77531029", "importaciones@electroandes.bo", "Av. Arce #2450, La Paz"),
    ("zofri", "Comercializadora Zofri Express Ltda.", "77104821-9", "+56 9 9120 4481", "operaciones@zofriexpress.cl", "Recinto Amurallado Manzana 7, Iquique"),
    ("baja_demo", "Importaciones Altiplano Sur S.R.L.", "9910234011", "+591 71009988", "contacto@altiplanosur.bo", "Av. Blanco Galindo Km 4, Cochabamba"),
]

CAMIONES_DATA = [
    ("4582-LPT", "Furgón seco · Volvo FH 460", "28000.00", EstadoCamion.DISPONIBLE),
    ("3910-SCZ", "Furgón seco · Scania R450", "28000.00", EstadoCamion.DISPONIBLE),
    ("1120-ORU", "Plataforma con lona · Mercedes Actros 2645", "24000.00", EstadoCamion.DISPONIBLE),
    ("2790-LPZ", "Furgón seco · Volvo FH 500", "28000.00", EstadoCamion.DISPONIBLE),
    ("5104-CBB", "Sider / Cortinero · Scania G410", "20000.00", EstadoCamion.DISPONIBLE),
    ("6028-LPZ", "Plataforma con lona · Volvo FMX 440", "26000.00", EstadoCamion.DISPONIBLE),
    ("1945-ORU", "Furgón seco · Mercedes Axor 2544", "22000.00", EstadoCamion.MANTENIMIENTO),
]

CONDUCTORES_DATA = [
    ("mario", "Mario Quispe", "Cat. C · 4829102", "+591 71520011", TipoVinculacion.PROPIO),
    ("pedro", "Pedro Mamani", "Cat. C · 5192831", "+591 72481920", TipoVinculacion.PROPIO),
    ("luis", "Luis Flores", "Cat. C · 3981204", "+591 70192834", TipoVinculacion.PROPIO),
    ("carlos", "Carlos Rojas", "Cat. C · 6102938", "+591 76123980", TipoVinculacion.AGREGADO),
    ("jorge", "Jorge Condori", "Cat. C · 4419280", "+591 71984210", TipoVinculacion.PROPIO),
    ("raul", "Raúl Gutiérrez", "Cat. C · 5738192", "+591 73459012", TipoVinculacion.AGREGADO),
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


def poblar_catalogos(*, clave_demo: str = "demo1234") -> dict[str, dict]:
    """Crea todos los catálogos maestros de forma ordenada y retorna índices en memoria."""
    geocercas: dict[str, Geocerca] = {}
    for codigo, nombre, tipo, ciudad, cat, lat, lng, radio in GEOCERCAS_DATA:
        geo = Geocerca.objects.create(
            codigo=codigo,
            nombre_zona=nombre,
            tipo_zona=tipo,
            ciudad_pais=ciudad,
            categoria_operativa=cat,
            latitud_centro=Decimal(lat),
            longitud_centro=Decimal(lng),
            radio_metros=Decimal(radio),
        )
        geocercas[codigo] = geo

    rutas: dict[str, Ruta] = {}
    for codigo, nombre, dist, tarifa, nodos in RUTAS_DATA:
        ruta = Ruta.objects.create(
            codigo=codigo,
            nombre=nombre,
            distancia_km=Decimal(dist),
            tarifa_base_usd=Decimal(tarifa),
        )
        for orden, cod_geo in enumerate(nodos, start=1):
            RutaGeocerca.objects.create(
                ruta=ruta,
                geocerca=geocercas[cod_geo],
                orden=orden,
            )
        rutas[codigo] = ruta

    clientes: dict[str, Cliente] = {}
    for clave, razon, nit, tel, correo, direccion in CLIENTES_DATA:
        clientes[clave] = Cliente.objects.create(
            razon_social=razon,
            nit_rut=nit,
            telefono=tel,
            correo_contacto=correo,
            direccion=direccion,
            estado=EstadoCliente.ACTIVO,
        )

    usuarios = poblar_usuarios(clientes, clave_demo=clave_demo)

    camiones: dict[str, Camion] = {}
    for placa, tipo, cap, estado in CAMIONES_DATA:
        camiones[placa] = Camion.objects.create(
            placa=placa,
            tipo_unidad=tipo,
            capacidad_kg=Decimal(cap),
            estado=estado,
        )

    conductores: dict[str, Conductor] = {}
    for clave, nombre, lic, tel, vinc in CONDUCTORES_DATA:
        conductores[clave] = Conductor.objects.create(
            nombre_completo=nombre,
            licencia=lic,
            telefono=tel,
            tipo_vinculacion=vinc,
        )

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
        "clientes": clientes,
        "usuarios": usuarios,
        "camiones": camiones,
        "conductores": conductores,
        "bahias": bahias,
    }
