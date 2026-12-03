# OYEOII Island

**Live site:** https://oyeoii-island.com

My portfolio as a small 3D game. You play a cat exploring a tropical island: read the signs, open treasure chests for coins, unlock project rooms, and hack a locked door to reach the first project.

## What it shows

- **3D and code:** the island, buildings and props were modelled in Blender and exported as glTF. The game is plain JavaScript with [three.js](https://threejs.org) (no framework, no build step).
- **Security by design:** a static site with no server code, database or logins. No email address on the page, location data stripped from every photo, HTTPS only, and SPF/DMARC records that stop anyone sending email in the domain's name.
- **A small lesson in Room 1:** the door terminal teaches hidden files, why base64 is encoding and not encryption, and rate limiting. The check runs in the browser, so it is a game, not real security. That is part of the lesson.

## Projects

| Room | Project | Status |
|---|---|---|
| 1 | OYEOII Island (this site) | Done |
| 2 | Network traffic analysis with Wireshark | In progress |
| 3 | Small office network in Packet Tracer | Planned |
| 4 | Security review of my own websites | Planned |
| 5 | Home SOC lab | Planned |
| 6 | Vulnerability scan and hardening | Planned |

## Run it locally

Any static file server works, for example:

```
python3 -m http.server 8000
```

then open http://localhost:8000.

## Credits

- Cat model "Cute Chubby Cat" by deko (Sketchfab)
- Font: Bitter (SIL Open Font License, see `Bitter-OFL.txt`)
- Built with three.js · inspired by Bruno Simon's portfolio

Contact: [LinkedIn](https://www.linkedin.com/in/linda-pattarawarin/)
