# Local test server with NO real keys: the cloud environment may hold live ones, so start from an empty environment.
exec env -i PATH="$PATH" HOME="$HOME" DATA_DIR="${DATA_DIR:-/tmp/withad-dev}" PORT="${PORT:-4000}" OWNER_EMAIL=owner@example.com OWNER_PASSWORD=owner-password-1 "$@" node --disable-warning=ExperimentalWarning server/index.js
