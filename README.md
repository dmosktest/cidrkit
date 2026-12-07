# cidrkit

IPv4/IPv6 CIDR toolkit in the browser: Smart Merge, Exclude, split, RFC class, PTR, config snippets, and CSV/JSON export.

Version 1.2.0.

## Demo

https://cidrkit.dmosk.net/

## Features

- Calc analytics: RFC/special-use class, IPv4 binary view, expanded IPv6, reverse DNS, mapped IPv4, optional EUI-64 from MAC on `/64`
- Smart Merge (default) and optional Supernet covering; strict adjacent merge still available; up to 128 lines
- Exclude: network A minus hole list B
- IPv4 and IPv6 split by prefix or power-of-two count
- Config snippets: Cisco ACL, MikroTik, iptables, Nginx, Terraform
- Shareable query with full UI state

Not in scope: interactive VLSM tree planner, WHOIS, geolocation, VPN copy.

## Develop

```bash
npm install
npm test
npm run build
```

## License

MIT
