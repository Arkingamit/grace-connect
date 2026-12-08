import { NextResponse } from 'next/server';
import * as XLSX from 'xlsx';
import { requireLibraryStaff } from '@/lib/library-access';
import { isLibraryConfigured, libraryReportRows, LibraryError } from '@/lib/library';

export async function GET() {
  const staff = await requireLibraryStaff();
  if (!staff) return NextResponse.json({ error: 'Library staff access is required.' }, { status: 403 });
  if (!isLibraryConfigured()) {
    return NextResponse.json({ error: 'Library is not configured yet.' }, { status: 503 });
  }
  try {
    const rows = await libraryReportRows();
    const sheet = XLSX.utils.json_to_sheet(rows);
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, 'Loans');
    const buffer = XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
    const stamp = new Date().toISOString().slice(0, 10);
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="grace-library-${stamp}.xlsx"`,
      },
    });
  } catch (error: any) {
    if (error instanceof LibraryError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('[admin/library/report]', error);
    return NextResponse.json({ error: 'Could not build the report.' }, { status: 500 });
  }
}
