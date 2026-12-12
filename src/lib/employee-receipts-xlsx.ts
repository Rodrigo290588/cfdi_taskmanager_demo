import JSZip from 'jszip'
import type { EmployeeReceiptListItem } from '@/lib/employee-payroll-service'

export interface EmployeeXlsxHeaderInfo {
  name: string
  email: string
  rfc: string
  organizationName: string
}

function escapeXml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function sanitizeExcelText(value: unknown): string {
  const str = value == null ? '' : String(value)
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`
  }
  return str
}

function colLetter(index1Based: number): string {
  let n = index1Based
  let result = ''
  while (n > 0) {
    const rem = (n - 1) % 26
    result = String.fromCharCode(65 + rem) + result
    n = Math.floor((n - 1) / 26)
  }
  return result
}

function textCell(ref: string, styleIdx: number, value: unknown): string {
  const safe = sanitizeExcelText(value)
  return `<c r="${ref}" s="${styleIdx}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(safe)}</t></is></c>`
}

function blankCell(ref: string, styleIdx: number): string {
  return `<c r="${ref}" s="${styleIdx}"/>`
}

function numberCell(ref: string, styleIdx: number, value: number): string {
  const num = Number.isFinite(value) ? Number(value.toFixed(2)) : 0
  return `<c r="${ref}" s="${styleIdx}"><v>${num}</v></c>`
}

function formulaCell(ref: string, styleIdx: number, formula: string): string {
  return `<c r="${ref}" s="${styleIdx}"><f>${escapeXml(formula)}</f></c>`
}

function buildRow(rowNum: number, cellsXml: string[], height: number): string {
  return `<row r="${rowNum}" ht="${height.toFixed(1)}" customHeight="1">${cellsXml.join('')}</row>`
}

function buildStylesXml(): string {
  // Style IDs (cellXfs):
  // 0: default
  // 1: title banner (navy #0F172A, white bold 13pt)
  // 2: metadata label (slate #F1F5F9, bold 10pt, border)
  // 3: metadata value (white, 10pt, border)
  // 4: table header (blue #1D4ED8, white bold 10pt, center wrap, border)
  // 5: body text left (white, 10pt, border)
  // 6: body text zebra (slate #F8FAFC, 10pt, border)
  // 7: body text center (white, 10pt, center, border)
  // 8: body text center zebra (slate #F8FAFC, 10pt, center, border)
  // 9: currency white (numFmtId=164, right, border)
  // 10: currency zebra (slate #F8FAFC, numFmtId=164, right, border)
  // 11: status VIGENTE (green #DCFCE7, #166534 bold, center, border)
  // 12: status CANCELADO (red #FEE2E2, #991B1B bold, center, border)
  // 13: status NO_ENCONTRADO (amber #FEF3C7, #92400E bold, center, border)
  // 14: total VIGENTES label (#DCFCE7, #166534 bold, left, border)
  // 15: total VIGENTES currency (#DCFCE7, #166534 bold, numFmtId=164, right, border)
  // 16: total CANCELADOS label (#FEE2E2, #991B1B bold, left, border)
  // 17: total CANCELADOS currency (#FEE2E2, #991B1B bold, numFmtId=164, right, border)
  // 18: neto VIGENTE bold white (numFmtId=164, bold, right, border)
  // 19: neto CANCELADO strike/muted red (numFmtId=164, #991B1B, right, border)

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="1">
    <numFmt numFmtId="164" formatCode="&quot;$&quot;#,##0.00"/>
  </numFmts>
  <fonts count="7">
    <font><sz val="10"/><color rgb="FF111827"/><name val="Calibri"/></font>
    <font><b/><sz val="13"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF111827"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF166534"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF991B1B"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF92400E"/><name val="Calibri"/></font>
  </fonts>
  <fills count="9">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF0F172A"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF1F5F9"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1D4ED8"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF8FAFC"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFDCFCE7"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFEE2E2"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFEF3C7"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFCBD5E1"/></left>
      <right style="thin"><color rgb="FFCBD5E1"/></right>
      <top style="thin"><color rgb="FFCBD5E1"/></top>
      <bottom style="thin"><color rgb="FFCBD5E1"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="20">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="left" vertical="center" indent="1"/></xf>
    <xf numFmtId="0" fontId="3" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="164" fontId="0" fillId="5" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="4" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="5" fillId="7" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="6" fillId="8" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="4" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="164" fontId="4" fillId="6" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="5" fillId="7" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="164" fontId="5" fillId="7" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="164" fontId="3" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="164" fontId="5" fillId="7" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
  </cellXfs>
  <cellStyles count="1">
    <cellStyle name="Normal" xfId="0" builtinId="0"/>
  </cellStyles>
  <tableStyles count="0" defaultTableStyle="TableStyleMedium2" defaultPivotStyle="PivotStyleLight16"/>
</styleSheet>`
}

function getSatStatusStyleIdx(status: EmployeeReceiptListItem['satStatus']): number {
  if (status === 'VIGENTE') return 11
  if (status === 'CANCELADO') return 12
  return 13
}

/**
 * Construye un libro Excel (.xlsx) con el listado de recibos de nómina filtrados
 * y filas de totales SUMIF para comprobar el resumen acumulado de vigentes.
 */
export async function buildEmployeeReceiptsXlsx(params: {
  employee: EmployeeXlsxHeaderInfo
  periodLabel: string
  receipts: EmployeeReceiptListItem[]
}): Promise<Uint8Array> {
  const { employee, periodLabel, receipts } = params
  const totalCols = 18
  const colWidths = [13, 23, 30, 15, 10, 12, 38, 16, 16, 18, 18, 18, 15, 17, 17, 15, 16, 18]

  const rows: string[] = []
  const merges: string[] = ['A1:R1', 'B2:D2', 'F2:I2', 'K2:R2', 'B3:D3', 'F3:I3', 'K3:R3']

  rows.push(
    buildRow(
      1,
      [
        textCell('A1', 1, 'Reporte de Recibos de Nómina — Comprobación de Totales del Empleado'),
        ...Array.from({ length: totalCols - 1 }, (_, i) => blankCell(`${colLetter(i + 2)}1`, 1))
      ],
      28
    )
  )

  rows.push(
    buildRow(
      2,
      [
        textCell('A2', 2, 'Empleado:'),
        textCell('B2', 3, employee.name),
        blankCell('C2', 3),
        blankCell('D2', 3),
        textCell('E2', 2, 'RFC Empleado:'),
        textCell('F2', 3, employee.rfc),
        blankCell('G2', 3),
        blankCell('H2', 3),
        blankCell('I2', 3),
        textCell('J2', 2, 'Organización:'),
        textCell('K2', 3, employee.organizationName),
        ...Array.from({ length: 7 }, (_, i) => blankCell(`${colLetter(i + 12)}2`, 3))
      ],
      20
    )
  )

  const generatedLocal = new Date(Date.now() - 360 * 60_000).toISOString().slice(0, 16).replace('T', ' ')
  rows.push(
    buildRow(
      3,
      [
        textCell('A3', 2, 'Correo:'),
        textCell('B3', 3, employee.email),
        blankCell('C3', 3),
        blankCell('D3', 3),
        textCell('E3', 2, 'Periodo consultado:'),
        textCell('F3', 3, periodLabel),
        blankCell('G3', 3),
        blankCell('H3', 3),
        blankCell('I3', 3),
        textCell('J3', 2, 'Generado (UTC-6):'),
        textCell('K3', 3, generatedLocal),
        ...Array.from({ length: 7 }, (_, i) => blankCell(`${colLetter(i + 12)}3`, 3))
      ],
      20
    )
  )

  rows.push(buildRow(4, [], 8))
  rows.push(
    buildRow(
      5,
      [
        textCell(
          'A5',
          14,
          'Nota: Los totales de las tarjetas del resumen anual solo suman los recibos con Estatus SAT = VIGENTE (los recibos CANCELADO quedan excluidos).'
        ),
        ...Array.from({ length: totalCols - 1 }, (_, i) => blankCell(`${colLetter(i + 2)}5`, 14))
      ],
      20
    )
  )
  merges.push('A5:R5')

  const headers = [
    'Fecha Pago',
    'Periodo Pago',
    'Empresa Emisora',
    'RFC Emisor',
    'Serie',
    'Folio',
    'Folio Fiscal (UUID)',
    'Tipo Nómina',
    'Estatus SAT',
    'Percepciones Gravadas',
    'Percepciones Exentas',
    'Total Percepciones',
    'ISR Retenido',
    'Otras Deducciones',
    'Total Deducciones',
    'Otros Pagos',
    'Subsidio Causado',
    'Neto Recibido'
  ]

  rows.push(
    buildRow(
      6,
      headers.map((h, idx) => textCell(`${colLetter(idx + 1)}6`, 4, h)),
      28
    )
  )

  receipts.forEach((item, index) => {
    const r = 7 + index
    const isZebra = index % 2 === 1
    const leftStyle = isZebra ? 6 : 5
    const centerStyle = isZebra ? 8 : 7
    const moneyStyle = isZebra ? 10 : 9
    const netoStyle = item.isCancelled ? 19 : 18

    rows.push(
      buildRow(
        r,
        [
          textCell(`A${r}`, centerStyle, item.fechaPago),
          textCell(`B${r}`, centerStyle, `${item.fechaInicialPago} a ${item.fechaFinalPago}`),
          textCell(`C${r}`, leftStyle, item.issuerName),
          textCell(`D${r}`, centerStyle, item.issuerRfc),
          textCell(`E${r}`, centerStyle, item.series || ''),
          textCell(`F${r}`, centerStyle, item.folio || ''),
          textCell(`G${r}`, leftStyle, item.uuid),
          textCell(`H${r}`, centerStyle, item.tipoNominaLabel),
          textCell(`I${r}`, getSatStatusStyleIdx(item.satStatus), item.satStatus),
          numberCell(`J${r}`, moneyStyle, item.totalPercepcionesGravadas),
          numberCell(`K${r}`, moneyStyle, item.totalPercepcionesExentas),
          numberCell(`L${r}`, moneyStyle, item.totalPercepciones),
          numberCell(`M${r}`, moneyStyle, item.isrRetenido),
          numberCell(`N${r}`, moneyStyle, item.otrasDeducciones),
          numberCell(`O${r}`, moneyStyle, item.totalDeducciones),
          numberCell(`P${r}`, moneyStyle, item.totalOtrosPagos),
          numberCell(`Q${r}`, moneyStyle, item.subsidioCausado),
          numberCell(`R${r}`, netoStyle, item.neto)
        ],
        20
      )
    )
  })

  const firstDataRow = 7
  const lastDataRow = Math.max(firstDataRow, 6 + receipts.length)
  const totalVigentesRow = (receipts.length > 0 ? lastDataRow : firstDataRow) + 2
  const totalCanceladosRow = totalVigentesRow + 1

  merges.push(`A${totalVigentesRow}:I${totalVigentesRow}`)
  merges.push(`A${totalCanceladosRow}:I${totalCanceladosRow}`)

  const vigentesSummaryCells = [
    textCell(`A${totalVigentesRow}`, 14, 'TOTAL RECIBOS VIGENTES (Suma reflejada en Resumen Acumulado)'),
    ...Array.from({ length: 8 }, (_, i) => blankCell(`${colLetter(i + 2)}${totalVigentesRow}`, 14))
  ]
  const canceladosSummaryCells = [
    textCell(`A${totalCanceladosRow}`, 16, 'TOTAL RECIBOS CANCELADOS (Excluidos del Resumen Acumulado)'),
    ...Array.from({ length: 8 }, (_, i) => blankCell(`${colLetter(i + 2)}${totalCanceladosRow}`, 16))
  ]

  for (let colIdx = 10; colIdx <= totalCols; colIdx++) {
    const col = colLetter(colIdx)
    if (receipts.length > 0) {
      vigentesSummaryCells.push(
        formulaCell(
          `${col}${totalVigentesRow}`,
          15,
          `SUMIF($I$${firstDataRow}:$I$${lastDataRow},"VIGENTE",${col}${firstDataRow}:${col}${lastDataRow})`
        )
      )
      canceladosSummaryCells.push(
        formulaCell(
          `${col}${totalCanceladosRow}`,
          17,
          `SUMIF($I$${firstDataRow}:$I$${lastDataRow},"CANCELADO",${col}${firstDataRow}:${col}${lastDataRow})`
        )
      )
    } else {
      vigentesSummaryCells.push(numberCell(`${col}${totalVigentesRow}`, 15, 0))
      canceladosSummaryCells.push(numberCell(`${col}${totalCanceladosRow}`, 17, 0))
    }
  }

  rows.push(buildRow(totalVigentesRow, vigentesSummaryCells, 24))
  rows.push(buildRow(totalCanceladosRow, canceladosSummaryCells, 22))

  const autoFilterLastRow = receipts.length > 0 ? lastDataRow : 6

  const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetViews>
    <sheetView workbookViewId="0">
      <pane ySplit="6" topLeftCell="A7" activePane="bottomLeft" state="frozen"/>
    </sheetView>
  </sheetViews>
  <sheetFormatPr defaultRowHeight="20"/>
  <cols>
    ${colWidths.map((w, idx) => `<col min="${idx + 1}" max="${idx + 1}" width="${w}" customWidth="1"/>`).join('\n    ')}
  </cols>
  <sheetData>
    ${rows.join('\n    ')}
  </sheetData>
  <autoFilter ref="A6:R${autoFilterLastRow}"/>
  <mergeCells count="${merges.length}">
    ${merges.map(m => `<mergeCell ref="${m}"/>`).join('\n    ')}
  </mergeCells>
  <pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/>
</worksheet>`

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
</Types>`

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="Recibos de Nómina" sheetId="1" r:id="rId1"/>
  </sheets>
  <calcPr calcId="191029" fullCalcOnLoad="1"/>
</workbook>`

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`

  const zip = new JSZip()
  zip.file('[Content_Types].xml', contentTypesXml)
  zip.file('_rels/.rels', rootRelsXml)
  zip.file('xl/workbook.xml', workbookXml)
  zip.file('xl/_rels/workbook.xml.rels', workbookRelsXml)
  zip.file('xl/styles.xml', buildStylesXml())
  zip.file('xl/worksheets/sheet1.xml', sheetXml)

  return zip.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 }
  })
}
