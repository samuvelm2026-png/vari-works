import logo from "../../assets/logo.png";

const money = (value) =>
  "₹" +
  Number(value ?? 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

export default function InvoiceSheet({ invoice, company, brand }) {
  const sales = invoice.direction === "sales";
  const industry =
    invoice.industry_details?.custom_industry ||
    invoice.industry_mode?.replace(/_/g, " ");
  return (
    <article
      className="invoice-sheet"
      style={{
        borderTopColor: { Plum: "#61367c", Slate: "#334155", Teal: "#115e59" }[
          brand?.accent || "Plum"
        ],
      }}
      data-paper={brand?.paper || "A4"}
      data-layout={brand?.layout}
      aria-label="Invoice preview"
    >
      <header className="bill-heading">
        <div className="bill-brand">
          <img src={brand?.logo || logo} alt="" />
          <strong>VariWorks</strong>
        </div>
        <div>
          <h2>{sales ? brand?.name || "Sales invoice" : "Purchase invoice"}</h2>
          <strong>{invoice.invoice_number}</strong>
          <p>{invoice.invoice_date}</p>
        </div>
      </header>
      <div className="bill-parties">
        <section>
          <h3>{sales ? "Issued by" : "Bill to"}</h3>
          <strong>{company?.legal_name}</strong>
          <p>
            {[
              company?.address_line1,
              company?.address_line2,
              company?.city,
              company?.pincode,
            ]
              .filter(Boolean)
              .join(", ")}
          </p>
          {company?.gstin && <p>GSTIN {company.gstin}</p>}
        </section>
        <section>
          <h3>{sales ? "Bill to" : "Supplier"}</h3>
          <strong>{invoice.party_name}</strong>
          <p>{invoice.party_address}</p>
          {invoice.party_gstin && <p>GSTIN {invoice.party_gstin}</p>}
          {invoice.party_state_code && (
            <p>State code {invoice.party_state_code}</p>
          )}
          {invoice.supplier_invoice_number && (
            <p>Supplier invoice {invoice.supplier_invoice_number}</p>
          )}
        </section>
      </div>
      <dl className="bill-meta">
        {[
          ["Status", invoice.status],
          ["Supply", invoice.supply_type?.replace(/_/g, " ")],
          ["Payment", invoice.payment_status],
          ["Industry", industry],
        ]
          .filter(([, value]) => value)
          .map(([key, value]) => (
            <div key={key}>
              <dt>{key}</dt>
              <dd>{value}</dd>
            </div>
          ))}
      </dl>
      <div className="bill-lines">
        <table>
          <thead>
            <tr>
              {[
                "Item / HSN or SAC",
                "Qty",
                "Rate",
                "Taxable",
                "GST",
                "Total",
              ].map((label) => (
                <th key={label}>{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {invoice.line_items.map((item) => (
              <tr key={item.id}>
                <td>
                  <strong>{item.description}</strong>
                  <small>{item.hsn_sac}</small>
                  {Number(item.discount_percent) > 0 && (
                    <small>Discount {item.discount_percent}%</small>
                  )}
                </td>
                <td>
                  {item.quantity}
                  <small>{item.unit}</small>
                </td>
                <td>{money(item.rate)}</td>
                <td>{money(item.taxable_value)}</td>
                <td>
                  {item.gst_rate}%
                  {["cgst", "sgst", "igst"]
                    .filter((tax) => Number(item[tax + "_amount"]) > 0)
                    .map((tax) => (
                      <small key={tax}>
                        {tax.toUpperCase()} {money(item[tax + "_amount"])}
                      </small>
                    ))}
                </td>
                <td>{money(item.line_total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="bill-end">
        <dl className="bill-totals">
          {[
            ["Taxable value", "taxable_value"],
            ["CGST", "cgst_amount"],
            ["SGST", "sgst_amount"],
            ["IGST", "igst_amount"],
            ["Round off", "round_off"],
            ["Grand total", "grand_total"],
          ].map(([label, key]) => (
            <div key={key}>
              <dt>{label}</dt>
              <dd>{money(invoice[key])}</dd>
            </div>
          ))}
        </dl>
        <div style={{ overflowWrap: "anywhere", whiteSpace: "pre-wrap" }}>
          {invoice.billing?.due && <p>Due {invoice.billing.due}</p>}
          {invoice.billing?.reference && (
            <p>Reference {invoice.billing.reference}</p>
          )}
          <p>{invoice.notes}</p>
          <p>{invoice.billing?.terms}</p>
          {brand?.note_label && (
            <p>
              <b>{brand.note_label}</b> {brand.note_value}
            </p>
          )}
          <p>{brand?.footer}</p>
        </div>
      </div>
    </article>
  );
}
