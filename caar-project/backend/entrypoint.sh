#!/bin/sh
set -e

python manage.py migrate --noinput

# Prod has DEBUG=0, so Django never collects static files on its own and the
# admin would render unstyled. WhiteNoise serves the result from /static/.
if [ "$DEBUG" != "1" ]; then
    python manage.py collectstatic --noinput --clear
fi

if [ "$DEBUG" = "1" ]; then
    python manage.py runserver 0.0.0.0:8000
else
    gunicorn config.wsgi:application --bind 0.0.0.0:8000 --workers 3
fi
