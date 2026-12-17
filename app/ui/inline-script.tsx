'use client';

// Inline <script> that runs on the server-rendered page only. The client-side
// type change stops React's dev warning about rendering <script> tags.
// Pattern from Next's "Preventing flash before hydration" guide.
export function InlineScript({ html }: { html: string }) {
  return (
    <script
      type={typeof window === 'undefined' ? 'text/javascript' : 'text/plain'}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
