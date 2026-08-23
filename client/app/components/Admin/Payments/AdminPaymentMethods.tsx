"use client";
import React, { FC, useEffect, useState } from "react";
import toast from "react-hot-toast";
import {
  useCreatePaymentMethodMutation,
  useDeletePaymentMethodMutation,
  useGetAdminPaymentMethodsQuery,
  useUpdatePaymentMethodMutation,
} from "@/redux/features/payments/paymentsApi";

const emptyForm = {
  name: "",
  accountName: "",
  accountNumber: "",
  instructions: "",
};

const AdminPaymentMethods: FC = () => {
  const { data, isLoading, refetch } = useGetAdminPaymentMethodsQuery(
    undefined,
    {},
  );
  const [createMethod, { isLoading: creating }] =
    useCreatePaymentMethodMutation();
  const [updateMethod] = useUpdatePaymentMethodMutation();
  const [deleteMethod] = useDeletePaymentMethodMutation();

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [qrBase64, setQrBase64] = useState<string | null>(null);

  useEffect(() => {
    if (creating) return;
  }, [creating]);

  const openCreate = () => {
    setEditingId(null);
    setForm(emptyForm);
    setQrBase64(null);
    setFormOpen(true);
  };

  const openEdit = (m: any) => {
    setEditingId(m._id);
    setForm({
      name: m.name ?? "",
      accountName: m.accountName ?? "",
      accountNumber: m.accountNumber ?? "",
      instructions: m.instructions ?? "",
    });
    setQrBase64(null);
    setFormOpen(true);
  };

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/"))
      return toast.error("QR must be an image");
    if (file.size > 5 * 1024 * 1024)
      return toast.error("Image must be under 5MB");
    const reader = new FileReader();
    reader.onloadend = () => setQrBase64(reader.result as string);
    reader.readAsDataURL(file);
  };

  const handleSave = async () => {
    if (!form.name.trim()) return toast.error("Method name is required");
    try {
      if (editingId) {
        await updateMethod({
          id: editingId,
          ...form,
          ...(qrBase64 ? { qrImage: qrBase64 } : {}),
        }).unwrap();
        toast.success("Payment method updated");
      } else {
        if (!qrBase64) return toast.error("QR image is required");
        await createMethod({ ...form, qrImage: qrBase64 }).unwrap();
        toast.success("Payment method created");
      }
      setFormOpen(false);
      refetch();
    } catch (error: any) {
      toast.error(error?.data?.message || "Could not save method");
    }
  };

  const toggleActive = async (m: any) => {
    try {
      await updateMethod({ id: m._id, isActive: !m.isActive }).unwrap();
      toast.success(m.isActive ? "Deactivated" : "Activated");
      refetch();
    } catch (error: any) {
      toast.error(error?.data?.message || "Could not update");
    }
  };

  const handleDelete = async (m: any) => {
    if (!window.confirm(`Delete "${m.name}"? This cannot be undone.`)) return;
    try {
      await deleteMethod(m._id).unwrap();
      toast.success("Deleted");
      refetch();
    } catch (error: any) {
      toast.error(error?.data?.message || "Could not delete");
    }
  };

  const methods = data?.paymentMethods ?? [];

  return (
    <div className="w-[90%] m-auto mt-8">
      <div className="flex items-center justify-between">
        <h1 className="text-[25px] font-Poppins font-[500] text-black dark:text-white">
          Payment QR Methods
        </h1>
        <button
          onClick={openCreate}
          className="bg-[#2190ff] hover:bg-[#147dd8] text-white px-4 py-2 rounded-lg text-[14px] font-semibold"
        >
          + New Method
        </button>
      </div>

      {isLoading ? (
        <p className="text-slate-500 mt-6">Loading...</p>
      ) : methods.length === 0 ? (
        <p className="text-slate-500 dark:text-slate-400 mt-6">
          No payment methods yet. Create one so students can pay via QR.
        </p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 mt-6">
          {methods.map((m: any) => (
            <div
              key={m._id}
              className="border border-slate-200 dark:border-slate-700 rounded-xl p-4 bg-white dark:bg-slate-900"
            >
              <div className="flex items-start gap-4">
                {m.qrImage?.url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={m.qrImage.url}
                    alt={`${m.name} QR`}
                    className="w-24 h-24 object-contain border rounded-lg p-1"
                  />
                )}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-black dark:text-white truncate">
                      {m.name}
                    </p>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                        m.isActive
                          ? "bg-green-100 text-green-700"
                          : "bg-slate-200 text-slate-600"
                      }`}
                    >
                      {m.isActive ? "Active" : "Hidden"}
                    </span>
                  </div>
                  {m.accountName && (
                    <p className="text-[13px] text-slate-500 truncate">
                      {m.accountName}
                    </p>
                  )}
                  {m.accountNumber && (
                    <p className="text-[13px] text-slate-500 truncate">
                      {m.accountNumber}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap gap-2 mt-3">
                <button
                  onClick={() => openEdit(m)}
                  className="text-[13px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 text-black dark:text-white"
                >
                  Edit
                </button>
                <button
                  onClick={() => toggleActive(m)}
                  className={`text-[13px] px-3 py-1.5 rounded-lg border ${
                    m.isActive
                      ? "border-yellow-400 text-yellow-600"
                      : "border-green-400 text-green-600"
                  }`}
                >
                  {m.isActive ? "Deactivate" : "Activate"}
                </button>
                <button
                  onClick={() => handleDelete(m)}
                  className="text-[13px] px-3 py-1.5 rounded-lg border border-red-300 text-red-600"
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {formOpen && (
        <div className="fixed inset-0 z-[999] bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl w-full max-w-md max-h-[90vh] overflow-y-auto p-6">
            <h2 className="text-[18px] font-semibold text-black dark:text-white pb-4">
              {editingId ? "Edit" : "New"} Payment Method
            </h2>

            <label className="block text-[13px] font-medium text-black dark:text-white pb-1">
              Name *
            </label>
            <input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. eSewa / Khalti / FonePay"
              className="w-full mb-3 border rounded-lg px-3 py-2 text-[14px] bg-transparent text-black dark:text-white border-slate-300 dark:border-slate-600"
            />

            <label className="block text-[13px] font-medium text-black dark:text-white pb-1">
              Account name
            </label>
            <input
              value={form.accountName}
              onChange={(e) =>
                setForm({ ...form, accountName: e.target.value })
              }
              placeholder="e.g. Super100 Pvt. Ltd."
              className="w-full mb-3 border rounded-lg px-3 py-2 text-[14px] bg-transparent text-black dark:text-white border-slate-300 dark:border-slate-600"
            />

            <label className="block text-[13px] font-medium text-black dark:text-white pb-1">
              Account number
            </label>
            <input
              value={form.accountNumber}
              onChange={(e) =>
                setForm({ ...form, accountNumber: e.target.value })
              }
              placeholder="e.g. 9800000000"
              className="w-full mb-3 border rounded-lg px-3 py-2 text-[14px] bg-transparent text-black dark:text-white border-slate-300 dark:border-slate-600"
            />

            <label className="block text-[13px] font-medium text-black dark:text-white pb-1">
              Instructions for students
            </label>
            <textarea
              value={form.instructions}
              onChange={(e) =>
                setForm({ ...form, instructions: e.target.value })
              }
              rows={2}
              placeholder="Scan with your app and pay the exact amount"
              className="w-full mb-3 border rounded-lg px-3 py-2 text-[14px] bg-transparent text-black dark:text-white border-slate-300 dark:border-slate-600"
            />

            <label className="block text-[13px] font-medium text-black dark:text-white pb-1">
              QR Image{" "}
              {editingId ? "(leave blank to keep current)" : "(required)"} *
            </label>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => handleFile(e.target.files?.[0])}
              className="block w-full text-[14px] file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:bg-[#2190ff] file:text-white file:cursor-pointer cursor-pointer mb-2"
            />

            <div className="flex gap-2 mt-4">
              <button
                disabled={creating}
                onClick={handleSave}
                className="flex-1 bg-[#2190ff] hover:bg-[#147dd8] disabled:opacity-60 text-white py-2.5 rounded-lg font-semibold text-[14px]"
              >
                {creating ? "Saving..." : "Save"}
              </button>
              <button
                onClick={() => setFormOpen(false)}
                className="flex-1 border border-slate-300 dark:border-slate-600 text-black dark:text-white py-2.5 rounded-lg font-semibold text-[14px]"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminPaymentMethods;
