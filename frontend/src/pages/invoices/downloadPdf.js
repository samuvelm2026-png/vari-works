import html2canvas from 'html2canvas'
import { PDFDocument, PageSizes } from 'pdf-lib'

// Render one sheet at a time to avoid the browser's maximum canvas height.
export async function downloadPdf(source, number) {
  const pdf = await PDFDocument.create()
  const [width, height] = PageSizes.A4
  const sheet = source.cloneNode(true)
  Object.assign(sheet.style, {
    position: 'absolute', left: '-10000px', top: '0', width: '794px', maxWidth: 'none',
    padding: '38px', minHeight: '0', boxShadow: 'none', border: 'none', borderTop: '4px solid #61367c',
  })
  sheet.querySelector('.bill-parties').style.flexDirection = 'row'
  const body = sheet.querySelector('tbody')
  const rows = Array.from(body.rows)
  body.replaceChildren()
  const totals = sheet.querySelector('.bill-end')
  totals.remove()
  document.body.append(sheet)
  try {
    await document.fonts.ready
    await sheet.querySelector('img').decode()
    const fits = () => sheet.offsetHeight <= 1122
    async function capture() {
      const canvas = await html2canvas(sheet, { scale: 2, windowWidth: 1200, logging: false, backgroundColor: '#ffffff' })
      const image = await pdf.embedJpg(canvas.toDataURL('image/jpeg', .96))
      const scale = Math.min(width / image.width, height / image.height)
      const page = pdf.addPage(PageSizes.A4)
      page.drawImage(image, { x: 0, y: height - image.height * scale, width: image.width * scale, height: image.height * scale })
      body.replaceChildren()
    }
    for (const row of rows) {
      body.append(row)
      if (!fits() && body.rows.length > 1) {
        row.remove()
        await capture()
        body.append(row)
      }
    }
    sheet.append(totals)
    if (!fits() && body.rows.length > 1) {
      totals.remove()
      const last = body.lastElementChild
      last.remove()
      await capture()
      body.append(last)
      sheet.append(totals)
    }
    await capture()
    const url = URL.createObjectURL(new Blob([await pdf.save()], { type: 'application/pdf' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'Invoice-' + String(number).replace(/[^a-z0-9._-]+/gi, '-') + '.pdf'
    document.body.append(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 60000)
  } finally {
    sheet.remove()
  }
}
