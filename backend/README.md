# LMS Backend

## Khalti payment configuration

Set the following environment variables in `backend/.env`:

- `KHALTI_SECRET_KEY` - Khalti secret key. Use the test key from `test-admin.khalti.com` for sandbox.
- `KHALTI_BASE_URL` - `https://dev.khalti.com/api/v2` (sandbox) or `https://khalti.com/api/v2` (production).
- `KHALTI_RETURN_URL` - frontend callback URL (for example `http://localhost:3000/payment/khalti`).
- `KHALTI_WEBSITE_URL` - website URL visible to Khalti.

## Payment endpoints

- `POST /api/v1/payment/initiate-khalti` (auth required)
  - Body: `{ "courseId": "<course_id>" }`
  - Response includes `pidx` and `payment_url`.

- `POST /api/v1/create-order` (auth required)
  - Body includes Khalti info from callback:
    - `courseId`
    - `payment_info`: `{ "provider": "khalti", "pidx": "...", "transaction_id": "..." }`
  - Backend verifies payment using Khalti lookup before creating the order.
