from io import BytesIO
from uuid import UUID
from datetime import date
from fastapi import APIRouter,Response
from openpyxl import Workbook
from openpyxl.styles import Font,PatternFill
from openpyxl.utils import get_column_letter
from pydantic import BaseModel,Field
import qrcode
from qrcode.image.svg import SvgPathImage
from app.api.v1.business import CID,DB,check,read

router=APIRouter(prefix="/insights",tags=["Insights"])

@router.get("/qr/{item}")
async def qr(item:UUID,c=CID,db=DB):
    r=await read(db,c,item,"items",lock=False)
    value=r["data"].get("sku") or str(item)
    check(len(value.encode())<=1000,"Shorten the SKU before generating a QR label")
    buf=BytesIO()
    qrcode.make(value,image_factory=SvgPathImage).save(buf)
    return Response(buf.getvalue(),media_type="image/svg+xml",headers={"Cache-Control":"private, no-store"})

class Export(BaseModel):
    columns:list[str]=Field(min_length=1,max_length=20)
    rows:list[list[str|int|float]]=Field(max_length=20000)

@router.post("/excel")
async def excel(p:Export,c=CID):
    book=Workbook()
    ws=book.active
    ws.title="VariWorks"
    widths=[12]*len(p.columns)
    for i,row in enumerate([p.columns,*p.rows],1):
        check(len(row)==len(widths),"Unexpected column count")
        for j,v in enumerate(row,1):
            if isinstance(v,str):
                check(len(v)<32768 and all(ord(ch)>=32 or ch in "\t\n\r" for ch in v),"Invalid spreadsheet text")
            cell=ws.cell(i,j,v)
            if isinstance(v,str):cell.data_type="s"
            if i==1:
                cell.font=Font(color="FFFFFF",bold=True)
                cell.fill=PatternFill("solid",fgColor="331345")
            widths[j-1]=min(55,max(widths[j-1],len(str(v))+4))
    for j,width in enumerate(widths,1):ws.column_dimensions[get_column_letter(j)].width=width
    ws.freeze_panes="A2"
    ws.auto_filter.ref=ws.dimensions
    buf=BytesIO()
    book.save(buf)
    return Response(buf.getvalue(),media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")

@router.get("/rates")
async def rates(c=CID,db=DB):
    from app.api.v1.business import query
    return await query(db, """SELECT i.id,i.invoice_number,i.invoice_date,i.party_name,
      l.item_id,l.description,l.unit,l.quantity,l.taxable_value
      FROM invoices i JOIN invoice_line_items l ON i.id=l.invoice_id
      WHERE i.company_id=:c AND i.direction='PURCHASE'
      AND i.status IN ('PENDING','FINALIZED') AND l.quantity>0
      ORDER BY i.invoice_date DESC,i.invoice_number""",c=c)
