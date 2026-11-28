# Sewa Sankalp — Admin panel

React 19 + Vite + TypeScript. Talks to the API in `../api`.

## Run it

```bash
# 1. API (in ../api)
npm run seed -- --demo     # services, roles, sample providers + sample requests
npm run create-admin       # Super Admin from ADMIN_EMAIL / ADMIN_PASSWORD in api/.env
npm run dev                # http://localhost:4000

# 2. Admin panel (here)
npm install
npm run dev                # http://localhost:3001
```

Set the API address in `.env` (`VITE_API_URL=http://localhost:4000`). For production, run `npm run build` and serve `dist/` as static files. The server must send `index.html` for unknown paths, because this is a single-page app. Also add the panel's URL to the API's `CORS_ORIGINS`.

## What's in it

| Page | What you can do | Needs permission |
|---|---|---|
| Dashboard | Counts by status, today's requests, requests per service, latest pending requests | `dashboard.view` |
| Customer requests | Filter and search bookings. Open one to **approve and assign a provider**, reassign, reject with a reason, or mark complete. Suggested providers are ranked: free in that slot first, then those covering the customer's area, then fewest upcoming jobs | `bookings.view`, plus `bookings.approve` for actions |
| Service providers | Add or edit providers, their services and areas, and switch them on or off | `providers.view` / `providers.manage` |
| Services | Edit prices and names, and show or hide services on the website | `services.view` / `services.manage` |
| Members | Add team members with a role, change roles, reset passwords, deactivate | `members.view` / `members.manage` |
| Roles & permissions | Create roles and pick their permissions from a checklist | `roles.view` / `roles.manage` |

The sidebar and buttons only show what your role allows. The API enforces the same rules, so hiding a button is a convenience, not the security boundary.

The **Super Admin** role has every permission by default. It is built in, so it can't be edited or deleted.
