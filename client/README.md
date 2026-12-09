This is a [Next.js](https://nextjs.org/) project bootstrapped with [`create-next-app`](https://github.com/vercel/next.js/tree/canary/packages/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/basic-features/font-optimization) to automatically optimize and load Inter, a custom Google Font.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js/) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/deployment) for more details.

## Khalti payment callback

This client uses Khalti redirect checkout.

- Checkout redirect starts from course details page.
- Khalti returns to `/payment/khalti`.
- The callback page finalizes order creation by calling backend `create-order` with Khalti `pidx`.

Set `NEXT_PUBLIC_SERVER_URI` to the backend API base ending in `/api/v1`.
For frontends on separate registrable domains, use an API hostname under each
frontend's registrable domain and route both hostnames to the backend (for
example, `api.super100.online` and `api.super100cee.com`). A shared API host
on another registrable domain can be treated as a third-party cookie, which
some browsers block even when CORS is configured correctly. Keep auth cookies
host-only; do not set a shared `Domain` attribute.

Make sure backend payment environment variables are configured.
