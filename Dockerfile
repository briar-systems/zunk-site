# the zunk.dev server image
#
# the server builds from what mach.toml pins. the docs are those of zunk's latest release, which
# its SHA256SUMS names, so a build after a release has the new ones and nothing here changes.
#
# build: installs mach, realizes the pinned dependencies, builds the server and runs its tests.
# generate: fetches the source of zunk's latest release and builds the docs from it. static:
# public/ with what was generated, precompressed. the final image holds the server, its
# configuration, public/ and the CA bundle, and nothing else.
#
# a failing test fails the build, and the deployment that is serving stays.

FROM debian:bookworm-slim AS base
RUN apt-get update \
    && apt-get install -y --no-install-recommends brotli ca-certificates curl git \
    && rm -rf /var/lib/apt/lists/*

FROM base AS build
WORKDIR /src
# pin the toolchain so fresh builds need no release-list API request
ENV MACH_VERSION=8.27.2
RUN curl -fsSL --retry 5 -o /opt/install.sh "https://raw.githubusercontent.com/briar-systems/mach/v${MACH_VERSION}/dist/install.sh" \
    && MACH_INSTALL_DIR=/usr/local/bin sh /opt/install.sh
COPY mach.toml ./
RUN mach dep pull . && mach dep verify .
COPY src src
RUN mach build . --profile release \
    && mach build . -a field -t wasm32 --profile release \
    && mach test . --timeout 5m
COPY hedge.toml ./

FROM base AS zunk
# fetched as a build input, so this layer is never reused across a release
ADD https://github.com/briar-systems/zunk/releases/latest/download/SHA256SUMS /opt/SHA256SUMS
RUN set -eu; \
    version=$(sed -n 's/^.* [ *]zunk-\(.*\)-linux-x86_64\.tar\.gz$/\1/p' /opt/SHA256SUMS); \
    [ -n "$version" ]; \
    mkdir /opt/zunk; \
    curl -fsSL --retry 5 "https://github.com/briar-systems/zunk/archive/refs/tags/v$version.tar.gz" | tar -xz -C /opt/zunk --strip-components=1; \
    printf '%s' "$version" > /opt/version

FROM node:22-bookworm-slim AS generate
WORKDIR /site
COPY .github/scripts .github/scripts
COPY test test
COPY src/web src/web
COPY public public
COPY --from=zunk /opt/zunk/doc /zunk/doc
COPY --from=zunk /opt/version /opt/version
RUN node .github/scripts/build.js /zunk "$(cat /opt/version)" && node --test

FROM base AS static
WORKDIR /src
COPY --from=generate /site/public public
COPY --from=build /src/out/wasm32/release/bin/field.wasm public/assets/field.wasm
RUN find public -type f \( -name '*.html' -o -name '*.css' -o -name '*.js' -o -name '*.svg' \
        -o -name '*.wasm' -o -name '*.txt' -o -name '*.xml' -o -name '*.sh' -o -name '*.ps1' \) \
        -exec gzip -9 -k -n {} \; -exec brotli -q 11 -k {} \;

FROM scratch
COPY --from=build /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/ca-certificates.crt
WORKDIR /srv/site
COPY --from=build /src/out/linux-x86_64/release/bin/site ./site
COPY --from=build /src/hedge.toml ./hedge.toml
COPY --from=static /src/public ./public
USER 65534:65534
ENV LISTEN=0.0.0.0:8080
EXPOSE 8080
STOPSIGNAL SIGTERM
# the configuration is the one argument, so a run can name another
ENTRYPOINT ["/srv/site/site"]
CMD ["/srv/site/hedge.toml"]
