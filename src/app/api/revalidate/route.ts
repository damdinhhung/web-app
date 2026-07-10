import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';

export async function GET() {
  try {
    // Purge the entire site's cache
    revalidatePath('/', 'layout');
    return NextResponse.json({ revalidated: true, now: Date.now(), message: "All cache purged successfully!" });
  } catch (err) {
    return NextResponse.json({ revalidated: false, message: "Error purging cache" }, { status: 500 });
  }
}
