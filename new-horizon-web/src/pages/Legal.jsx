// Public pages the app stores link to: the terms of use, the privacy policy
// and how to delete an account. All are reachable without signing in.
import { Link } from "react-router-dom";

const SUPPORT_EMAIL = (import.meta.env.VITE_SUPPORT_EMAIL || "").trim();
const UPDATED = "November 30, 2026";

function Shell({ title, updated = UPDATED, children }) {
  return (
    <main className="min-h-screen bg-slate-950 text-slate-300 px-6 py-16">
      <article className="max-w-2xl mx-auto leading-relaxed">
        <p className="text-amber-500 text-xs tracking-widest uppercase">New Horizon</p>
        <h1 className="mt-2 text-3xl font-semibold text-white tracking-tight">{title}</h1>
        <p className="mt-2 text-sm text-slate-500">Last updated {updated}</p>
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

// Apple 1.2 and Google Play's user-generated content policy ask apps where
// members post and message to publish rules that define objectionable content
// and to have members accept them when they join.
export function TermsOfUse() {
  return (
    <Shell title="Terms of use and community rules" updated="December 9, 2026">
      <p>
        New Horizon is a community for people coming home after incarceration and the people who stand with them. By
        creating an account or using the website or phone app, you agree to these terms and to our{" "}
        <Link to="/privacy" className="text-amber-400 hover:text-amber-300">privacy policy</Link>.
      </p>

      <H2>Who can join</H2>
      <p>You must be 18 or older. One account per person, using your own name and an email address you control.</p>

      <H2>Community rules</H2>
      <p>There is no tolerance for objectionable content or abusive members. Do not post, send or share:</p>
      <ul className="list-disc pl-6 space-y-2">
        <li>Harassment, bullying, threats, or hate based on race, ethnicity, religion, gender, sexual orientation, disability or record.</li>
        <li>Sexual content, nudity, or anything that sexualizes minors.</li>
        <li>Violence, glorification of crime, or encouragement of self-harm.</li>
        <li>Offers or requests for drugs, weapons or other illegal goods and services.</li>
        <li>Scams, spam, or attempts to get money, passwords or personal details from other members.</li>
        <li>Another person&rsquo;s private information, such as their address, case details or photos, without their consent.</li>
        <li>Pretending to be someone else, including staff, employers or officials.</li>
      </ul>

      <H2>Reporting, blocking and moderation</H2>
      <p>
        You can report or block any member from their profile or a chat, and report any message. Moderators review
        reports within 24 hours, remove content that breaks these rules, and suspend or remove members who post it. A
        word filter also stops some abusive language before it is posted.
      </p>

      <H2>Your content</H2>
      <p>
        You keep ownership of what you post. You let us show it to other members so the community works. Your offense
        category is never shown to other members. You can delete your account and its data at any time; see{" "}
        <Link to="/delete-account" className="text-amber-400 hover:text-amber-300">how to delete your account</Link>.
      </p>

      <H2>Jobs and listings</H2>
      <p>
        Jobs come from employers and partners. We do our best to keep them accurate but can&rsquo;t promise that every
        listing is current or that any employer will hire you.
      </p>

      <H2>Ending access</H2>
      <p>
        We may suspend or close accounts that break these rules or put other members at risk. You can stop using New
        Horizon and delete your account at any time.
      </p>

      <H2>Contact</H2>
      <p>Questions or concerns: <Contact />.</p>
    </Shell>
  );
}
