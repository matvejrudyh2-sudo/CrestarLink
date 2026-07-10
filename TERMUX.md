# Termux server instruction for CrestarLink

## 1. Install Termux

Use Termux from F-Droid, not the old Play Market build.

## 2. Install and start

```bash
pkg update && pkg upgrade -y
pkg install git -y
git clone https://github.com/YOUR_GITHUB_USERNAME/CrestarLink.git
cd CrestarLink
bash scripts/termux-setup.sh
nano project/config.json
bash scripts/termux-start.sh
```

Open:

```text
http://127.0.0.1:3000
```

## 3. Keep server working longer

In Termux:

```bash
termux-wake-lock
bash scripts/termux-start.sh
```

Disable battery optimization for Termux in Android settings.

## 4. Domain crestarlink.me with Cloudflare Tunnel

Best path:

1. Add `crestarlink.me` to Cloudflare.
2. Change nameservers at your domain registrar to Cloudflare nameservers.
3. In Cloudflare Zero Trust create a tunnel.
4. Public hostname: `crestarlink.me` -> `http://localhost:3000`.
5. Run the tunnel command in Termux while `bash scripts/termux-start.sh` is running.

If `cloudflared` is available in Termux:

```bash
pkg install cloudflared
cloudflared tunnel login
cloudflared tunnel create crestarlink
cloudflared tunnel route dns crestarlink crestarlink.me
cloudflared tunnel run crestarlink
```

If Termux cannot install `cloudflared`, use a VPS or run the Cloudflare tunnel on a PC/server instead.
