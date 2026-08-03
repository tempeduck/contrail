# Docker transition and publishing note

## Role

`contrail` is the sanitized public mirror of the private `radar-dash` repository.
It already includes a Dockerfile and an example Compose file. It is a publication
source, not the source for Robert's private live deployment.

## Recommendation

Public images should be built only from a sanitized, reviewed `contrail` commit.
Never build the public image directly from the private `radar-dash` working tree.
Publishing source and publishing a Docker image are distinct release steps.

The documented `tempeduck/radar-dash:latest` image must not be assumed current
until its build and registry state are verified. Prefer immutable version tags in
public examples, with `latest` updated only after the same image is validated.

## Intended release flow

1. Develop and validate privately in `radar-dash`.
2. Run the private repository's sanitizing publication script.
3. Review the resulting `contrail` diff and leak-gate result.
4. Tag the public source release.
5. Build a multi-architecture image from that exact public commit.
6. Publish the immutable version tag, validate it, and then update `latest`.

Public release automation should report the source commit and image digest and
must never receive private station data, `.env` files, SQLite data, SSH material,
admin tokens, internal documentation, or private screenshots.
