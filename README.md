# Print-facebook-post

Sitio web para convertir publicaciones de Facebook en un **PDF listo para imprimir** con formato limpio en tamaño **Carta (Letter)** o **A4**.

## Métodos incluidos

1. **Enlace oficial (Facebook Embed / oEmbed):** Pega el enlace de una publicación pública para mostrar el recuadro oficial de inserción de Meta (`plugins/post.php` / `video.php`). Si ejecutas `server.js` con un `FB_OEMBED_ACCESS_TOKEN` oficial de Meta (permiso `oEmbed Read`), también verifica los metadatos vía Graph API.
2. **Pegar contenido (Recomendado para PDF nítido):** Pega el texto, autor, fecha, métricas e imágenes (o presiona `Ctrl+V` para pegar capturas de pantalla directamente). Genera un PDF vectorial perfecto mediante la impresión del navegador.
3. **Código Embed:** Pega el código `<iframe>` o `<blockquote>` del menú **··· → Insertar** de una publicación pública.

## Nota sobre bloqueos y antibots

Este proyecto **no incluye técnicas para evadir bloqueos antibots ni suplantar a un usuario humano** (ni scraping automatizado, proxies ni falsificación de huellas del navegador). Utiliza únicamente los mecanismos oficiales de inserción de Meta y la composición manual para imprimir sin problemas.

## Cómo ejecutarlo

Puedes abrir `index.html` directamente en tu navegador, o iniciar el servidor local (requiere Node.js 18+, sin dependencias externas):

```bash
npm start
```

Para activar la consulta opcional a la API oficial oEmbed de Meta:

```bash
export FB_OEMBED_ACCESS_TOKEN="TU_APP_ID|TU_CLIENT_TOKEN"
npm start
```

Luego pulsa **Imprimir / Guardar PDF** y elige **Guardar como PDF** en tu navegador.
