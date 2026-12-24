# Sourced by the other scripts. Uses Node 24 from nvm when the terminal has an older Node, for this command only.
node_major() { node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0; }
if [ "$(node_major)" -lt 24 ]; then
  for dir in "${NVM_DIR:-$HOME/.nvm}"/versions/node/v24.*/bin; do
    if [ -x "$dir/node" ]; then PATH="$dir:$PATH"; fi
  done
  export PATH
  if [ "$(node_major)" -lt 24 ]; then
    echo "BHED needs Node.js 24. This terminal has $(node --version 2>/dev/null || echo none). Run: nvm install 24 && nvm use 24" >&2
    exit 1
  fi
fi
