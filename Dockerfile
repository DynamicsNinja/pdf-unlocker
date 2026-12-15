FROM nginx:1.27-alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY security-headers.conf /etc/nginx/security-headers.conf
COPY public/ /usr/share/nginx/html/

# Cache-busting: point every page at its scripts and stylesheet with a hash of the file's
# contents (app.js -> app.js?v=1a2b3c4d5e), so a new deploy can never mix new HTML with
# old JavaScript that a browser or CDN still has cached.
RUN cd /usr/share/nginx/html \
 && for f in app.js i18n.js zip.js vendor/qpdf.js pages.css; do \
      h=$(md5sum "$f" | cut -c1-10); \
      sed -i -e "s#\"$f\"#\"$f?v=$h\"#g" -e "s#\"/$f\"#\"/$f?v=$h\"#g" *.html; \
    done \
 && grep -ho '[a-z/]*\.\(js\|css\)?v=[0-9a-f]*' *.html | sort -u

EXPOSE 80
