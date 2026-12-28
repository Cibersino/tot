# Política de privacidad — toT

Fecha de vigencia: `2026-12-27`\
Versión app: `2.0.0`

## 1. Resumen

toT es una app principalmente local.

- La app **no recopila telemetría** ni métricas de uso.

- El texto que ingresas, pegas o editas se procesa **localmente**. El conteo, la estimación y la organización también se realizan en tu equipo. La extracción de texto de archivos puede utilizar el servicio opcional Google OCR, descrito en la sección 3.3.

- La app guarda **configuración y estado** en el equipo del usuario.

- La app puede conectarse a Internet para comprobar automáticamente si hay actualizaciones, abrir enlaces externos, utilizar Google OCR y obtener diccionarios del corrector ortográfico. La app **no descarga ni instala actualizaciones automáticamente**. La sección 3 describe las condiciones de cada conexión.

## 2. Datos que la app procesa

### 2.1 Texto del usuario

La app procesa el texto que ingresas, pegas o importas para realizar conteos, estimaciones, edición, organización y otras funciones locales.

El texto que ingresas, pegas o editas se procesa sin transmitirlo a servicios externos. La extracción nativa tampoco envía el contenido de los archivos a dichos servicios. Si habilitas Google OCR, la extracción de texto de archivos puede implicar el envío de su contenido a Google, en las condiciones descritas en la sección 3.3.

### 2.2 Configuración y estado local

La app puede guardar localmente, según su uso y configuración:

- preferencias de usuario, por ejemplo idioma;

- estado de ventanas y sesión;

- texto actual y estado de trabajo;

- archivos temporales locales creados por la app para ciertos flujos de procesamiento de archivos;

- presets de WPM y su personalización;

- snapshots guardados por el usuario;

- estado local del test de velocidad de lectura, incluido el pool local de textos, el archivo externo de estado de uso y payloads opcionales de preguntas;

- datos del editor de tareas, incluidas listas, biblioteca, rutas locales y hosts/URLs permitidos;

- estado local de la integración Google OCR.

La app guarda estos datos **en tu equipo**. El uso de datos de autorización para la integración Google OCR se describe en la sección 3.3.

### 2.3 Test de velocidad de lectura

El test de velocidad de lectura funciona localmente.

- Si el test se inicia desde el texto actual, ese texto se reutiliza localmente.

- Si se inicia desde el pool local, la app puede marcar localmente ese texto como usado para evitar repeticiones hasta que el usuario restablezca el pool.

- Ni el texto del test, ni el WPM medido, ni las respuestas de comprensión se envían a Internet.

## 3. Conectividad y terceros

### 3.1 Verificación de actualizaciones (GitHub)

La app puede consultar automáticamente información pública sobre las versiones publicadas en GitHub para determinar si existe una más reciente y, si el usuario lo decide, abrir en el navegador externo la página oficial de descarga.

- La app **no envía tu texto** durante esta verificación.

- GitHub puede ver la IP y metadatos estándar de la conexión HTTPS.

- La app **no descarga** ni **instala** actualizaciones por sí sola.

### 3.2 Apertura de enlaces externos por acción del usuario

La app puede abrir enlaces externos cuando el usuario lo solicita. Los enlaces web se abren en el navegador externo del sistema; los enlaces de correo y archivos se abren mediante las aplicaciones correspondientes del sistema. Al acceder a un servicio externo, este puede recibir la dirección IP y los metadatos normales de conexión.

- En el editor de tareas, los enlaces web remotos se limitan a HTTPS y pueden requerir confirmación.

- El acceso a archivos ubicados en la red, incluidas las comprobaciones previas a su apertura, puede generar conexiones y procesos de autenticación gestionados por el sistema operativo.

### 3.3 OCR conectado con Google

Google OCR es una función opcional de reconocimiento óptico de caracteres que utiliza servicios de Google para extraer texto de imágenes y PDFs. Para utilizarla debes habilitar la integración y autorizar a la app mediante tu cuenta de Google. Una vez habilitada, la app puede utilizar este servicio como parte de la extracción de texto de los archivos que selecciones, sin que tengas que elegir expresamente OCR para cada archivo.

- La autorización se realiza en el **navegador externo del sistema**, no dentro de un navegador embebido en la app.

- La app utiliza un cliente OAuth de un proyecto de Google Cloud gestionado por el responsable de la app. La configuración del cliente se distribuye con la app.

- El alcance solicitado para esta función es **`drive.file`**.

- La integración puede comunicarse con Google para comprobar su disponibilidad y mantener la autorización, incluso cuando la extracción termina realizándose localmente. Estas comunicaciones no incluyen el nombre, la ruta ni el contenido de los archivos seleccionados.

- Google OCR solo recibe los archivos seleccionados por el usuario para la extracción de texto que se procesan mediante este servicio, o los archivos derivados que la app genera para ese procesamiento (por ejemplo, un PDF con el rango de páginas seleccionado).

- Durante el procesamiento, Google recibe el contenido enviado, su nombre y tipo de archivo, el idioma indicado para el reconocimiento cuando corresponda, los datos de autorización necesarios y los metadatos normales de conexión. Google crea un documento temporal convertido y devuelve a la app el texto extraído.

- Los desarrolladores **no reciben** esos archivos, ni el texto extraído, ni notificaciones de esas operaciones.

- Al finalizar el procesamiento, la app intenta eliminar de inmediato el documento temporal creado en Google y muestra una advertencia si detecta que no pudo eliminarlo. Las interrupciones o los fallos de comunicación pueden dejar documentos temporales en Google Drive sin que la app pueda detectarlo.

- Las **credenciales OAuth** gestionadas por la app para OCR y los **tokens locales** de esa integración se almacenan localmente en la instancia de la app.

- El token OCR se cifra mediante **Electron safeStorage** y los mecanismos de protección del sistema operativo. Si no está disponible un mecanismo de protección compatible, Google OCR no puede utilizarse y la app conserva el token local existente, si lo hubiera.

- Si el usuario elige `Menú > Preferencias > Desconectar Google OCR`, la app intenta revocar el token guardado de Google y, si eso tiene éxito, elimina el archivo de token local de OCR. Las credenciales OAuth locales gestionadas por la app pueden mantenerse para permitir una reconexión posterior.

- Como control externo adicional, el usuario también puede revocar el acceso de la app desde los controles de permisos o seguridad de su Cuenta de Google.

### 3.4 Corrector ortográfico

En Windows y Linux, el corrector ortográfico puede descargar automáticamente los diccionarios necesarios para el idioma configurado desde el servicio de distribución de Chromium (Google), si aún no están disponibles localmente. El servicio puede recibir información sobre el diccionario solicitado y los metadatos normales de conexión, incluida la dirección IP. La comprobación ortográfica se realiza localmente, sin enviar el texto a ese servicio.

### 3.5 Sin analítica ni publicidad

La app no integra servicios de analítica, publicidad, seguimiento ni SDKs de telemetría.

## 4. Permisos

La app funciona con los permisos que le concede el sistema operativo. Utiliza el acceso al sistema de archivos para procesar los archivos que le indicas y para leer y guardar los datos y recursos necesarios para su funcionamiento.

## 5. Retención y control por el usuario

- La configuración y el estado persistente de la app se guardan en tu dispositivo. La eliminación de los documentos temporales creados por Google OCR se describe en la sección 3.3.

- Algunos flujos de procesamiento pueden crear archivos temporales locales en un directorio temporal propio de la app. La app intenta eliminarlos durante la operación y al cierre normal de la sesión, aunque la limpieza puede quedar incompleta, por ejemplo, si se interrumpe la ejecución.

- Los PDFs generados que el usuario decide conservar explícitamente se guardan fuera de ese directorio temporal y no forman parte de esa limpieza.

- Si solo quieres desconectar Google OCR, usa `Menú > Preferencias > Desconectar Google OCR`.

- Puedes eliminar los datos locales borrando la configuración o el estado de la app en tu sistema, o desinstalando la app y eliminando sus archivos de configuración.

- Si contactas al desarrollador por correo o mediante GitHub Issues, el desarrollador recibe solo la información que decidas incluir.

- Los mensajes de soporte y cualquier archivo o texto enviado voluntariamente al desarrollador pueden conservarse solo durante el tiempo razonablemente necesario para responder, investigar problemas o cumplir obligaciones legales.

- Puedes solicitar la eliminación de datos de soporte controlados por el desarrollador escribiendo a `cibersino@gmail.com`.

## 6. Cambios a esta política

Si en el futuro la app incorpora nuevas formas de conectividad o tratamiento de datos, esta política se actualizará y el cambio se reflejará en la documentación del proyecto.

## 7. Contacto

Para dudas, bugs o sugerencias, usar GitHub Issues del repositorio oficial o escribir a `cibersino@gmail.com`.
