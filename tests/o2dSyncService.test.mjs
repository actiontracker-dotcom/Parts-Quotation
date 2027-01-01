import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

// This service has no imports; loading its source as ESM lets Node test the
// actual production functions without adding a transpiler to the project.
const source = readFileSync(new URL("../src/lib/services/o2dSyncService.js", import.meta.url), "utf8");
const { syncToO2d } = await import(`data:text/javascript;base64,${Buffer.from(source).toString("base64")}`);

function quotation(date) {
  return {
    quotationNo: "TEST/Q000001",
    customer: { customerName: "Test Customer", gstNo: "TEST-GST", emailTo: "test@example.invalid" },
    quotation: { paymentTerms: "Advance", termsOfDelivery: "Test terms", quotationDate: "01/01/2027" },
    followup: { orderNumber: "TEST-ORDER", orderReceivedDate: "01/01/2027", expectedDeliveryDate: date },
    items: [{ partNumber: "TEST-PART", description: "Test item", quantity: 2, unitPrice: 10, gstRate: "18" }],
  };
}

for (const [input, expected] of [
  ["15/01/2027", "2027-01-15"],
  ["2027-01-15", "2027-01-15"],
  ["01/02/2027", "2027-02-01"],
  ["31/12/2027", "2027-12-31"],
  ["29/02/2028", "2028-02-29"],
]) {
  test(`sync sends ${input} as ${expected}`, async () => {
    const previousUrl = process.env.O2D_SYNC_API_URL;
    const previousSecret = process.env.O2D_SYNC_SECRET;
    const previousFetch = globalThis.fetch;
    let request;
    try {
      process.env.O2D_SYNC_API_URL = "https://mock.invalid/api/sync/quotations";
      process.env.O2D_SYNC_SECRET = "test-only";
      globalThis.fetch = async (url, options) => {
        request = { url, options };
        return { ok: true, json: async () => ({ orderId: "mock-order" }) };
      };
      const result = await syncToO2d(quotation(input));
      assert.equal(result.success, true);
      assert.equal(new URL(request.url).pathname, "/api/sync/quotations");
      assert.equal(request.options.method, "POST");
      const payload = JSON.parse(request.options.body);
      assert.equal(payload.expectedDeliveryDate, expected);
      assert.equal(payload.customer.expectedDeliveryDate, input);

      assert.equal(payload.quotationNo, "TEST/Q000001");
      assert.equal(payload.customer.customerName, "Test Customer");
      assert.equal(payload.customer.gstNo, "TEST-GST");
      assert.equal(payload.customer.email, "test@example.invalid");
      assert.equal(payload.customer.orderNumber, "TEST-ORDER");
      assert.equal(payload.paymentTerms, "Advance");
      assert.equal(payload.termsOfDelivery, "Test terms");
      assert.equal(payload.orderReceivedDate, "01/01/2027");
      assert.equal(payload.items.length, 1);
      assert.equal(payload.items[0].partNo, "TEST-PART");
      assert.equal(payload.items[0].qty, 2);
      assert.equal(payload.items[0].unitPrice, 10);
      assert.equal(payload.items[0].gstRate, 18);
    } finally {
      globalThis.fetch = previousFetch;
      if (previousUrl === undefined) delete process.env.O2D_SYNC_API_URL;
      else process.env.O2D_SYNC_API_URL = previousUrl;
      if (previousSecret === undefined) delete process.env.O2D_SYNC_SECRET;
      else process.env.O2D_SYNC_SECRET = previousSecret;
    }
  });
}

for (const input of ["29/02/2027", "31/02/2027", "", "2027-02-29", "2027-13-01"]) {
  test(`sync continues without root date for ${JSON.stringify(input)}`, async () => {
    const previousUrl = process.env.O2D_SYNC_API_URL;
    const previousSecret = process.env.O2D_SYNC_SECRET;
    const previousFetch = globalThis.fetch;
    let request;
    try {
      process.env.O2D_SYNC_API_URL = "https://mock.invalid/api/sync/quotations";
      process.env.O2D_SYNC_SECRET = "test-only";
      globalThis.fetch = async (url, options) => {
        request = { url, options };
        return { ok: true, json: async () => ({ orderId: "mock-order" }) };
      };
      const result = await syncToO2d(quotation(input));
      assert.equal(result.success, true);
      assert.equal(new URL(request.url).pathname, "/api/sync/quotations");
      const payload = JSON.parse(request.options.body);
      assert.equal(Object.hasOwn(payload, "expectedDeliveryDate"), false);
      assert.equal(payload.customer.expectedDeliveryDate, input);
      assert.equal(payload.customer.customerName, "Test Customer");
      assert.equal(payload.items[0].partNo, "TEST-PART");
      assert.equal(payload.paymentTerms, "Advance");
    } finally {
      globalThis.fetch = previousFetch;
      if (previousUrl === undefined) delete process.env.O2D_SYNC_API_URL;
      else process.env.O2D_SYNC_API_URL = previousUrl;
      if (previousSecret === undefined) delete process.env.O2D_SYNC_SECRET;
      else process.env.O2D_SYNC_SECRET = previousSecret;
    }
  });
}
