# CrestarLink

Private Minecraft bot web panel.

## Run on PC (Windows)

After downloading and extracting the repository, open PowerShell in the repository folder and run:

```powershell
npm install
npm start
```

You can also run it from the `project` folder:

```powershell
cd project
npm install
npm start
```

On the first start, `project/config.json` is created automatically from `project/config.example.json`. Open the panel at http://localhost:3000/panel.html. Edit `project/config.json` only when you want to change the Minecraft server, bot name, version, owner, port, or AI settings.

## Run on Android with Termux

Install Termux from F-Droid, then:

```bash
pkg update && pkg upgrade -y
pkg install git -y
git clone https://github.com/YOUR_GITHUB_USERNAME/CrestarLink.git
cd CrestarLink
bash scripts/termux-setup.sh
nano project/config.json
bash scripts/termux-start.sh
```

Open on the phone:

```text
http://127.0.0.1:3000
```

If another device is on the same Wi-Fi, open:

```text
http://PHONE_LOCAL_IP:3000
```

Find phone IP in Termux:

```bash
ip addr show wlan0
```

## Domain crestarlink.me

A phone usually cannot receive public internet traffic directly because of mobile NAT/CGNAT. Use one of these:

1. Recommended: Cloudflare Tunnel to expose the Termux server as https://crestarlink.me.
2. Alternative: VPS hosting, then point DNS A record to the VPS IP.
3. Local only: use phone IP on the same Wi-Fi, without public domain.

## Important secret warning

Do not commit `project/config.json`. It contains local server settings and API keys. Use `project/config.example.json` as the template.
