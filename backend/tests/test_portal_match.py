import base64
import json
from types import SimpleNamespace
from unittest import TestCase
from app.services.portal_response import match_qr

class Match(TestCase):
    def test_match(self):
        bill=SimpleNamespace(party_gstin="buyer",invoice_number="INV/26-27/00001",invoice_date="2026-12-12",grand_total=236)
        data=dict(SellerGstin="seller",BuyerGstin="buyer",DocNo=bill.invoice_number,DocTyp="INV",DocDt="12/12/2026",TotInvVal=236,Irn="a"*64)
        def fixture():
            encoded=base64.urlsafe_b64encode(json.dumps({'data':json.dumps(data)}).encode()).decode().rstrip('=')
            return 'test.'+encoded+'.fixture'
        self.assertEqual(match_qr(fixture(),bill,"seller"),data["Irn"])
        for key in data:
            old=data[key]
            data[key]="wrong"
            with self.assertRaises(ValueError):
                match_qr(fixture(),bill,"seller")
            data[key]=old
