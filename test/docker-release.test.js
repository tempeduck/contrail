const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const read = file => fs.readFileSync(file, 'utf8');

test('published container supports non-root local and remote feeder detection', () => {
  const dockerfile = read('Dockerfile');
  assert.match(dockerfile, /apk add --no-cache docker-cli openssh-client sshpass/);
  assert.match(dockerfile, /USER node/);

  const compose = read('docker-compose.yml.example');
  assert.match(compose, /image: tempeduck\/radar-dash:1\.11\.1/);
  assert.match(compose, /user: "\$\{PUID:-1000\}:\$\{PGID:-1000\}"/);
  assert.match(compose, /\/var\/run\/docker\.sock/);
  assert.match(compose, /DOCKER_GID/);
  assert.match(compose, /\/home\/node\/\.ssh\/id_ed25519:ro/);
  assert.match(compose, /healthcheck:/);
});

test('Docker documentation explains pinned updates and runtime permissions', () => {
  const readme = read('README.md');
  const updating = read('UPDATING.md');
  assert.match(readme, /linux\/amd64 and\s+> linux\/arm64/);
  assert.match(readme, /Values containing `\$` should be enclosed in single quotes/);
  assert.match(readme, /image already contains the Docker CLI/);
  assert.match(readme, /published image already includes `sshpass`/);
  assert.match(updating, /Change its `image:` from the\s+old tag to the new tag first/);
  assert.match(updating, /Pinned tags are recommended/);
});
