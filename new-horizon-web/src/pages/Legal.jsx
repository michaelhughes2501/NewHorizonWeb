// Public pages the app stores link to: the privacy policy and how to delete
// an account. Both are reachable without signing in.
import { Link } from "react-router-dom";

const SUPPORT_EMAIL = (import.meta.env.VITE_SUPPORT_EMAIL || "").trim();
const UPDATED = "November 30, 2026";

function Shell({ title, children }) {
  return (
    <main className="min-h-screen bg-slate-950 text-slate-300 px-6 py-16">
      <article className="max-w-2xl mx-auto leading-relaxed">
        <p className="text-amber-500 text-xs tracking-widest uppercase">New Horizon</p>
        <h1 className="mt-2 text-3xl font-semibold text-white tracking-tight">{title}</h1>
        <p className="mt-2 text-sm text-slate-500">Last updated {UPDATED}</p>
        <div className="mt-8 space-y-6 text-base">{children}</div>
        <p className="mt-12 text-sm">
          <Link to="/" className="text-amber-400 hover:text-amber-300">Back to New Horizon</Link>
        </p>
      </article>
    </main>
  );
}

function H2({ children }) {
  return <h2 className="text-xl font-semibold text-white pt-4">{children}</h2>;
}

function Contact() {
  if (SUPPORT_EMAIL) {
    return (
      <a className="text-amber-400 hover:text-amber-300" href={`mailto:${SUPPORT_EMAIL}`}>
        {SUPPORT_EMAIL}
      </a>
    );
  }
  return <span>the contact form on our website</span>;
}

export function PrivacyPolicy() {
  return (
    <Shell title="Privacy policy">
      <p>
        New Horizon is a community for people rebuilding life after incarceration. This policy explains what we
        collect when you use the New Horizon website or phone app, why, who can see it, and how to delete it.
      </p>

      <H2>What we collect</H2>
      <ul className="list-disc pl-6 space-y-2">
        <li><strong>Account:</strong> your email address, name and password (stored as a secure hash by our sign-in provider).</li>
        <li><strong>Profile:</strong> anything you choose to add, such as age, state, bio, interests, release year, offense category and a photo.</li>
        <li><strong>What you do in the app:</strong> messages you send, posts, likes, saved jobs, job applications and the note you add to them, and reports you file.</li>
        <li><strong>Device:</strong> a push notification token if you allow notifications, and basic technical logs (such as IP address and time of a request) kept by our hosting provider for security.</li>
      </ul>

      <H2>Your criminal history stays private</H2>
      <p>
        Your offense category is never shown to other members. Other members can see only your public profile:
        name, photo, age, bio, interests, release year and, if you allow it, your state. You can hide your whole
        profile from the community in your privacy settings.
      </p>

      <H2>How we use it</H2>
      <p>
        To run your account, show you members, jobs and resources, deliver messages and notifications, keep the
        community safe (including reviewing reports), and fix problems. We do not sell your data, and we do not use
        it for advertising.
      </p>

      <H2>Who we share it with</H2>
      <ul className="list-disc pl-6 space-y-2">
        <li>Other members see your public profile and the messages and posts you send them.</li>
        <li>Service providers that run the app for us: Neon (database and sign-in) and Vercel (hosting). If you connect Google services, Google receives what that connection needs.</li>
        <li>Authorities, only when the law requires it.</li>
      </ul>

      <H2>Safety tools</H2>
      <p>
        You can block any member, which hides them from you and stops messages both ways, and you can report a
        member, post or message. Reports are reviewed by our moderators.
      </p>

      <H2>Deleting your data</H2>
      <p>
        You can delete your account at any time, in the app or on the website. Deleting it removes your sign-in,
        profile, photos, messages, posts, likes, saved jobs, applications and notifications. See{" "}
        <Link to="/delete-account" className="text-amber-400 hover:text-amber-300">how to delete your account</Link>.
      </p>

      <H2>Age</H2>
      <p>New Horizon is for adults 18 and over.</p>

      <H2>Contact</H2>
      <p>
        Questions about this policy or your data: <Contact />.
      </p>
    </Shell>
  );
}

export function DeleteAccount() {
  return (
    <Shell title="Delete your New Horizon account">
      <p>You can delete your account yourself, at any time, without reinstalling the app.</p>

      <H2>On the website</H2>
      <ol className="list-decimal pl-6 space-y-2">
        <li><Link to="/" className="text-amber-400 hover:text-amber-300">Sign in to New Horizon</Link>.</li>
        <li>Open <strong>Profile</strong>, then the <strong>Account</strong> tab.</li>
        <li>Choose <strong>Delete my account and all data</strong> and confirm.</li>
      </ol>

      <H2>In the phone app</H2>
      <ol className="list-decimal pl-6 space-y-2">
        <li>Open the <strong>Profile</strong> tab.</li>
        <li>Choose <strong>Delete account</strong> and confirm.</li>
      </ol>

      <H2>What is deleted</H2>
      <p>
        Your sign-in, profile, photos, messages, posts, likes, saved jobs, job applications and notifications are
        removed straight away and can&rsquo;t be recovered. Reports you filed about others are removed too. If someone
        else reported you, we keep the report itself but it no longer links to your account.
      </p>

      <H2>Can&rsquo;t sign in?</H2>
      <p>
        Contact us at <Contact /> from the email address on your account, and we&rsquo;ll delete it for you.
      </p>
    </Shell>
  );
}
