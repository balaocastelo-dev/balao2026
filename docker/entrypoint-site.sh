#!/bin/sh
# Sobe como root só para criar a pasta dos arquivos e entregar o processo
# ao usuário nextjs. STORAGE_DIR vazio = a gaveta não usa disco.
set -e
if [ -n "$STORAGE_DIR" ]; then
  mkdir -p "$STORAGE_DIR"
  chown -R nextjs:nodejs "$STORAGE_DIR" || true
fi
exec gosu nextjs node server.js
