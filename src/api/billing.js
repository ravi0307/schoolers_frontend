import client from "./client";

export const getDashboard = () => client.get("/billing/dashboard").then((r) => r.data);
export const listSchools = () => client.get("/billing/schools").then((r) => r.data);
export const getConfig = (schoolId) => client.get(`/billing/schools/${schoolId}/config`).then((r) => r.data);
export const getSchoolPayments = (schoolId, params = {}) => client.get(`/billing/schools/${schoolId}/payments`, { params }).then((r) => r.data);
export const saveConfig = (schoolId, data) => client.put(`/billing/schools/${schoolId}/config`, data).then((r) => r.data);
export const preview = (schoolId, data) => client.post(`/billing/schools/${schoolId}/preview`, data).then((r) => r.data);
export const getSupplier = () => client.get("/billing/supplier").then((r) => r.data);
export const saveSupplier = (data) => client.put("/billing/supplier", data).then((r) => r.data);
export const listInvoices = (params = {}) => client.get("/billing/invoices", { params }).then((r) => r.data);
export const createInvoice = (data) => client.post("/billing/invoices", data).then((r) => r.data);
export const getInvoice = (id) => client.get(`/billing/invoices/${id}`).then((r) => r.data);
export const getPayments = (id) => client.get(`/billing/invoices/${id}/payments`).then((r) => r.data);
export const addPayment = (id, data) => client.post(`/billing/invoices/${id}/payments`, data).then((r) => r.data);
export const downloadInvoicePdf = (id) => client.get(`/billing/invoices/${id}/pdf`, { responseType: "blob" }).then((r) => r.data);
export const getInvoicePrint = (id) => client.get(`/billing/invoices/${id}/print`, { responseType: "text" }).then((r) => r.data);
