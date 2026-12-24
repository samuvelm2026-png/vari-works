import { QRCodeSVG } from "qrcode.react";
import { money } from "./shared";
import { Link } from "react-router-dom";
export default function Pay({ invoice: i, brand, company, staff = false }) {
  if (
    !i ||
    i.direction !== "sales" ||
    !(i.open > 0) ||
    ["cancelled", "draft"].includes(i.status)
  )
    return null;
  if (!brand?.upi)
    return staff ? (
      <Link className="btn-secondary" to="/branding">
        Set up UPI in Invoice design
      </Link>
    ) : (
      <p>Contact the business for payment instructions.</p>
    );
  const uri =
    "upi://pay?" +
    new URLSearchParams({
      pa: brand.upi,
      pn: company.legal_name,
      am: Number(i.open).toFixed(2),
      cu: "INR",
      tn: i.invoice_number,
    })
      .toString()
      .replaceAll("+", "%20");
  return (
    <details className="my-3 print:hidden">
      <summary className="cursor-pointer font-semibold text-purple-900">
        {staff ? "Collect" : "Pay"} {money(i.open)} via UPI
      </summary>
      <div className="flex gap-4 items-center flex-wrap p-3 bg-purple-50 rounded-xl">
        <QRCodeSVG value={uri} size={164} marginSize={4} />
        <div className="max-w-md break-words">
          <b>
            {company.legal_name} · {brand.upi}
          </b>
          <p>
            Check the recipient and amount in your UPI app. Pay only once. The
            balance updates after the business confirms receipt.
          </p>
          <a href={uri} className="btn-primary mt-2">
            Open UPI app
          </a>
        </div>
      </div>
    </details>
  );
}
