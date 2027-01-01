import BackButton from "@/components/BackButton";
import BottomNav from "@/components/BottomNav";

const cardShadow = { boxShadow: "0 12px 32px -24px rgba(43,42,38,0.3)" } as const;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="rounded-3xl border border-line bg-card px-4 py-4 sm:px-6 sm:py-5" style={cardShadow}>
      <h2 className="font-serif-display text-[16px] font-semibold text-ink-900">{title}</h2>
      <div className="mt-1.5 space-y-2 text-[13.5px] leading-relaxed text-ink-600">{children}</div>
    </section>
  );
}

export default function PrivacyPage() {
  return (
    <div className="min-h-dvh bg-cream-50 md:pl-60 lg:pl-64">
      <main className="mx-auto w-full max-w-3xl px-5 pb-16 pt-6 sm:px-8 md:pt-10">
          <div className="flex items-center gap-3">
            <BackButton fallbackHref="/about" />
            <h1 className="font-serif-display flex-1 text-center text-[20px] font-semibold text-ink-900">
              Privacy Policy
            </h1>
            <span className="w-10" aria-hidden />
          </div>
          <p className="mt-1.5 text-center text-[12.5px] tabular-nums text-ink-400">
            Last updated 14 September 2026
          </p>

          <div className="mt-5 flex flex-col gap-3">
            <section
              aria-label="Summary"
              className="rounded-3xl border border-forest-600/25 bg-[#eef2e8] px-4 py-4 dark:bg-[#242e27]"
            >
              <h2 className="font-serif-display text-[16px] font-semibold text-ink-900">
                The short version
              </h2>
              <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-900">
                Your library lives on your device first. It is only copied to the cloud if you
                sign in, and only so your own devices stay in sync. There is no advertising, no
                analytics, and your data is never sold. Book searches go to Open Library — that is
                the one outside service that sees what you look up.
              </p>
            </section>

            <Section title="1. What Bookkeeper stores">
              <p>
                <span className="font-medium text-ink-900">Your account (only if you sign in):</span>{" "}
                your name, email address, and — for email sign-up — a securely hashed password
                (never stored in plain text). If you use Google sign-in, Google shares your name,
                email and profile photo with us.
              </p>
              <p>
                <span className="font-medium text-ink-900">Your library:</span> the books you add
                (titles, authors, page counts, covers, statuses), your reading sessions (pages read
                and minutes), and your loan notes — including the names of people you lend to or
                borrow from, which you type in yourself.
              </p>
              <p>
                <span className="font-medium text-ink-900">App preferences:</span> small settings
                like your theme, accent colour and library view, kept only on your device.
              </p>
            </Section>

            <Section title="2. Where it lives">
              <p>
                Everything is saved in a database on your own device first, so the app works fully
                offline. If you sign in, your books and sessions are also synced to a private
                cloud database (hosted on Litebase), namespaced to your account — no other user can
                see it. Signing out stops syncing; what is already on the device stays on the
                device.
              </p>
              <p>
                If you clear the app&apos;s site data, uninstall it, or wipe the device, the local
                copy is gone. Keep a JSON backup (Profile → Backups) if that thought worries you.
              </p>
            </Section>

            <Section title="3. Who else sees your data">
              <ul className="list-disc space-y-2 pl-4">
                <li>
                  <span className="font-medium text-ink-900">Open Library.</span> Book search,
                  barcode lookups and book details come from openlibrary.org, so your search terms
                  and the books you look up are visible to them, along with the usual technical
                  details (like your IP address). Cover images are fetched through our own server
                  rather than directly. Their handling of that data is governed by their own
                  policies, not this one.
                </li>
                <li>
                  <span className="font-medium text-ink-900">Google (only if you use it).</span>{" "}
                  Google handles the sign-in itself and your profile photo loads from
                  Google&apos;s servers. Using email sign-up avoids Google entirely.
                </li>
                <li>
                  <span className="font-medium text-ink-900">Our hosting and database providers.</span>{" "}
                  The companies that host this app and its database necessarily hold the data
                  described above on their servers. They do not receive anything beyond what the
                  app needs to run.
                </li>
              </ul>
              <p>
                That is the complete list. There are no analytics SDKs, no advertising trackers,
                and no social-media embeds. Fonts are bundled with the app — they are not fetched
                from Google or anyone else.
              </p>
            </Section>

            <Section title="4. Camera">
              <p>
                The barcode scanner uses your camera only while you are actively scanning, and only
                to read the ISBN digits off a book. Camera frames are processed on your device and
                never uploaded or stored. You can revoke camera permission in your browser at any
                time.
              </p>
            </Section>

            <Section title="5. Backups you make">
              <p>
                A JSON backup you download is an ordinary file on your device — from that moment it
                is yours to look after. Anyone you share it with can read your whole library,
                including loan names, so share it carefully or not at all.
              </p>
            </Section>

            <Section title="6. Deleting your data">
              <p>
                Deleting a book or session inside the app removes it from your view; for syncing
                reasons a tombstone marker (a &ldquo;deleted&rdquo; flag, not the content) is kept
                on the server so your other devices stay consistent.
              </p>
              <p>
                You can delete your whole account yourself in Settings → Danger zone. That
                immediately and permanently erases your account and every book and session synced
                to the cloud — there is no undo and no recovery afterwards. Your on-device library
                is not touched: it stays in this browser until you clear the app&apos;s site data,
                and per-book delete is always available if you only want to remove single books.
              </p>
            </Section>

            <Section title="7. A note on other people's names">
              <p>
                Loan notes contain names of real people — your friends and family. That is your own
                private note-taking, but please only record what you are comfortable holding, and
                remember it travels with your backups and your synced account.
              </p>
            </Section>

            <Section title="8. Questions and changes">
              <p>
                Bookkeeper is a small independent project, not a company with a legal department.
                If you have questions about your data, contact whoever provided you with this copy
                of the app. If this policy changes materially, the &ldquo;last updated&rdquo; date
                above will change with it — significant changes will also be noted on the Version
                page.
              </p>
            </Section>
          </div>

          <p className="font-serif-display mt-6 text-center text-[13px] italic text-ink-400">
            Your shelf is yours.
          </p>
      </main>
      <BottomNav desktopOnly />
    </div>
  );
}
