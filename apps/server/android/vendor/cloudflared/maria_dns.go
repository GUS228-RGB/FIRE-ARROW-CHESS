package main

import (
	"context"
	"net"
	"os"
	"strings"
	"time"
)

// MARIA OPEN SERVER: no Android não existe /etc/resolv.conf e o resolvedor em Go puro tenta
// 127.0.0.1:53 e [::1]:53 ("connection refused"). Se CLOUDFLARED_DNS estiver definida
// (ex.: "1.1.1.1:53,8.8.8.8:53"), as consultas DNS passam a ir para esses servidores.
func init() {
	list := strings.TrimSpace(os.Getenv("CLOUDFLARED_DNS"))
	if list == "" {
		return
	}
	var servers []string
	for _, s := range strings.Split(list, ",") {
		if s = strings.TrimSpace(s); s != "" {
			servers = append(servers, s)
		}
	}
	if len(servers) == 0 {
		return
	}
	net.DefaultResolver = &net.Resolver{
		PreferGo: true,
		Dial: func(ctx context.Context, network, _ string) (net.Conn, error) {
			d := net.Dialer{Timeout: 3 * time.Second}
			var last error
			for _, s := range servers {
				c, err := d.DialContext(ctx, network, s)
				if err == nil {
					return c, nil
				}
				last = err
			}
			return nil, last
		},
	}
}
