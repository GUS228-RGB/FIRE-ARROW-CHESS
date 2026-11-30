# cloudflared para Android (arm64) — build próprio

`cloudflared-arm64` é o **cloudflared 2025.9.1** (https://github.com/cloudflare/cloudflared, licença Apache-2.0)
compilado como programa estático para Linux/arm64, com **uma única alteração**: o arquivo `maria_dns.go`.

**Por quê:** o binário oficial é estático (Go puro). No Android não existe `/etc/resolv.conf`, então o Go tenta
`127.0.0.1:53` e `[::1]:53` e falha com `lookup api.trycloudflare.com ... connection refused`.
`maria_dns.go` faz o Go usar os servidores da variável de ambiente `CLOUDFLARED_DNS` (o app define
`1.1.1.1:53,8.8.8.8:53`). Sem essa variável, o comportamento é o do cloudflared original.
O app também define `SSL_CERT_DIR` para os certificados do Android.

**Como foi compilado** (Go 1.24, dependências do próprio repositório em `vendor/`):

    git clone --depth 1 --branch 2025.9.1 https://github.com/cloudflare/cloudflared
    cp maria_dns.go cloudflared/cmd/cloudflared/
    cd cloudflared
    GOFLAGS=-mod=vendor CGO_ENABLED=0 GOOS=linux GOARCH=arm64 go build -trimpath -ldflags="-s -w" -o cloudflared-arm64 ./cmd/cloudflared

O `scripts/prepare.js` copia este arquivo para `app/libnode/bin/arm64-v8a/libcloudflared.so`.
**Não testado em aparelho.** A correção de DNS foi testada só em x86 (servidor DNS falso local).
