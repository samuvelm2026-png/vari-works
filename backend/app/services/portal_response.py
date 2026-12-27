"""Match imported references to our bill. This is not signature verification."""
import base64
import json
import re
from decimal import Decimal
from datetime import date

def match_qr(token, bill, seller):
    if not re.fullmatch(r'[\w-]+\.[\w-]+\.[\w-]+', token, re.ASCII) or len(token)>2800:
        raise ValueError("Use the original SignedQRCode string from the IRP response.")
    try:
        raw = token.split('.')[1]
        payload = json.loads(base64.urlsafe_b64decode(raw + '=' * (-len(raw)%4)))
        data = payload.get('data', payload)
        if isinstance(data, str):
            data = json.loads(data)
        irn = data['Irn']
        ok = (data['SellerGstin']==seller and data['BuyerGstin']==bill.party_gstin
              and data['DocNo'].upper()==bill.invoice_number.upper() and data['DocTyp']=='INV'
              and data['DocDt']==date.fromisoformat(bill.invoice_date).strftime('%d/%m/%Y')
              and Decimal(str(data['TotInvVal']))==Decimal(str(bill.grand_total))
              and re.fullmatch('[a-fA-F0-9]{64}',irn))
    except (ValueError, KeyError, TypeError, ArithmeticError, AttributeError, RecursionError):
        raise ValueError("Cannot read this QR payload. Use an IRP JSON response.") from None
    if not ok:
        raise ValueError("QR does not match this seller, buyer, document, date or amount.")
    return irn.lower()
