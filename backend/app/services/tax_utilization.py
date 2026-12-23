"""Illustrative utilization of already eligible credits, excluding RCM and other restrictions."""
from decimal import Decimal

def estimate_utilization(liability, credit):
    heads=('igst','cgst','sgst')
    due={h:Decimal(str(liability[h])) for h in heads}
    available={h:Decimal(str(credit[h])) for h in heads}
    if any(not x.is_finite() or x<0 for x in [*due.values(),*available.values()]): raise ValueError('Invalid amount')
    used={}
    for source,target in [('igst','igst'),('igst','cgst'),('igst','sgst'),('cgst','cgst'),('sgst','sgst'),('cgst','igst'),('sgst','igst')]:
        amount=min(available[source],due[target]); available[source]-=amount; due[target]-=amount; used[source+'_'+target]=amount
    return {'cash':due,'remaining_credit':available,'used':used}
