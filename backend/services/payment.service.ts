import axios from "axios";

const khaltiBaseUrl =
  process.env.KHALTI_BASE_URL || "https://dev.khalti.com/api/v2";

export const getKhaltiAuthHeaders = () => ({
  Authorization: `Key ${process.env.KHALTI_SECRET_KEY}`,
  "Content-Type": "application/json",
});

// verify an existing khalti payment by pidx
export const lookupKhaltiPayment = async (pidx: string) => {
  const response = await axios.post(
    `${khaltiBaseUrl}/epayment/lookup/`,
    { pidx },
    {
      headers: getKhaltiAuthHeaders(),
    }
  );

  return response.data;
};

interface IKhaltiInitiatePayload {
  amount: number; // paisa
  purchaseOrderId: string;
  purchaseOrderName: string;
  customerInfo: {
    name: string;
    email: string;
    phone?: string;
  };
  merchantExtra: Record<string, unknown>;
  returnUrl?: string;
}

// initiate a khalti e-payment
export const initiateKhaltiPayment = async (payload: IKhaltiInitiatePayload) => {
  const response = await axios.post(
    `${khaltiBaseUrl}/epayment/initiate/`,
    {
      return_url:
        payload.returnUrl ||
        process.env.KHALTI_RETURN_URL ||
        `${process.env.ORIGIN || "http://localhost:3000"}/payment/khalti`,
      website_url:
        process.env.KHALTI_WEBSITE_URL ||
        process.env.ORIGIN ||
        "http://localhost:3000",
      amount: payload.amount,
      purchase_order_id: payload.purchaseOrderId,
      purchase_order_name: payload.purchaseOrderName,
      customer_info: {
        name: payload.customerInfo.name,
        email: payload.customerInfo.email,
        phone: payload.customerInfo.phone || "9800000001",
      },
      merchant_name: "Super100",
      merchant_extra: JSON.stringify(payload.merchantExtra),
    },
    {
      headers: getKhaltiAuthHeaders(),
    }
  );

  return response.data;
};
