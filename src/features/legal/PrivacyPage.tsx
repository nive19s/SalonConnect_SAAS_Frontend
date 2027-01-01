import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { legal } from '@/config/legal';
import LegalPage, { Clause, Detail, Points, PrivacyEmail } from './LegalPage';

interface Kept {
  what: string;
  details: ReactNode;
  why: string;
  basis: string;
  howLong: string;
}

/**
 * Keep this true to what the app does. Periods come from the API: SessionCleanup (sign-ins) and
 * app.notifications.retention (emails). Nothing else is deleted by itself yet.
 */
const KEPT: Kept[] = [
  {
    what: 'Your account',
    details: 'Name, email, language and password, and your phone number and photo if you add them. We store the password in a form nobody can read.',
    why: 'So you can sign in and book.',
    basis: 'Our agreement with you.',
    howLong: 'As long as you have the account.',
  },
  {
    what: 'Your bookings',
    details: 'Salon, service, time and price; your name, phone number and email; the note you write; and every change to the booking.',
    why: 'So the salon can expect you and reach you, and you can look back.',
    basis: 'Our agreement with you.',
    howLong: 'As long as you have the account. After that, only what we need for an open complaint or must keep by law.',
  },
  {
    what: 'Your reviews',
    details: 'Your stars and text, with your name and photo.',
    why: 'To help others choose a salon.',
    basis: 'Our interest in honest reviews.',
    howLong: 'Until you ask us to delete them.',
  },
  {
    what: 'Problems you report',
    details: 'What you write, your photos, the salon\'s answers, and what we decide and why.',
    why: 'To find out what happened and settle it fairly.',
    basis: 'Our interest in settling complaints fairly.',
    howLong: 'As long as we need it to settle the complaint and answer questions about it later.',
  },
  {
    what: 'Emails we send you',
    details: 'The address and the text.',
    why: 'To tell you about your bookings and your account.',
    basis: 'Our agreement with you.',
    howLong: '90 days.',
  },
  {
    what: 'Your sign-ins',
    details: 'Internet (IP) address, browser and time.',
    why: 'To protect your account.',
    basis: 'Our interest in keeping accounts safe.',
    howLong: 'About 60 days after you last used that sign-in.',
  },
  {
    what: 'A record of actions',
    details: 'Who did what and when, for example who made a booking or looked at contact details.',
    why: 'To find out what happened when something goes wrong, and to stop misuse.',
    basis: 'Our interest in a safe service.',
    howLong: 'As long as we need it for that.',
  },
  {
    what: 'If you run a salon or work at one',
    details: 'The salon\'s names, address and contact details; your role, services, working hours and time off with its reason.',
    why: 'To list the salon and offer the right times.',
    basis: 'Our agreement with the salon and with you.',
    howLong: 'As long as the salon is on Glamora. After that, only what we need for an open complaint or must keep by law.',
  },
];

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy notice" intro="What we know about you, why, who sees it, and what you can ask us to do.">
      <Clause title="Who we are">
        <p>
          Glamora is run by <Detail value={legal.companyName} name="company name" />, <Detail value={legal.companyAddress} name="company address" />.
          We decide how your data is used. For anything about your data, write to <PrivacyEmail />.
        </p>
        {legal.dataProtectionOfficer && <p>Our data protection officer is {legal.dataProtectionOfficer}.</p>}
      </Clause>

      <Clause title="What we keep, and why">
        <ul className="divide-y divide-line border-y border-line">
          {KEPT.map((item) => (
            <li key={item.what} className="space-y-2 py-5">
              <h3 className="font-medium">{item.what}</h3>
              <p>{item.details}</p>
              <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
                <Reason label="Why">{item.why}</Reason>
                <Reason label="What allows us to">{item.basis}</Reason>
                <Reason label="How long">{item.howLong}</Reason>
              </dl>
            </li>
          ))}
        </ul>
        <p>
          If a salon books a visit for you, for example when you call, the salon gives us your name, your phone number and
          sometimes your email. We use them only for that booking.
        </p>
      </Clause>

      <Clause title="What you have to give us">
        <p>
          You need a name and email for an account, and also a phone number to book. Without them we can't do it.
          Your photo and the note to the salon are your choice. The salon reads the note, so only write what it needs to know,
          for example an allergy. If you report a problem, you decide what you write and which photos you add. We take out hidden details,
          such as where a photo was taken, before it leaves your device.
        </p>
      </Clause>

      <Clause title="Who sees it">
        <Points>
          <li><strong>The salon you book with</strong> sees your name, phone number, email, note and booking.</li>
          <li>
            <strong>If you report a problem,</strong> the salon's owner and managers see your report and its photos. They don't see the messages you
            write only to Glamora. Nobody else outside Glamora sees any of it.
          </li>
          <li><strong>Everyone</strong> can see your reviews, with your name and photo. For people who take bookings at a salon, everyone can see their name, photo and services.</li>
          <li><strong>Glamora's team</strong> sees what it needs to help you. Your contact details stay hidden until someone opens them, and we keep a record of who did.</li>
          <li>
            <strong>Companies that work for us:</strong> our servers are run by <Detail value={legal.hosting} name="hosting company and country" />,
            and our emails are sent by <Detail value={legal.emailDelivery} name="email company and country" />.
          </li>
          <li><strong>Google and Unsplash</strong> deliver fonts and photos for our pages. Your browser asks them directly, so they see your internet address.</li>
          <li><strong>Courts and authorities</strong>, when the law makes us.</li>
        </Points>
        <p>We don't sell your data, and we don't use it for advertising.</p>
      </Clause>

      <Clause title="Outside Sri Lanka">
        <p>Google and Unsplash are outside Sri Lanka, and so may be the companies that work for us; their countries are named above. <Detail value="" name="lawyer: how data is protected there" /></p>
      </Clause>

      <Clause title="What we keep in your browser">
        <p>The key that keeps you signed in, forms you haven't finished, and the salon you chose if you work at more than one. There are no advertising or tracking cookies.</p>
      </Clause>

      <Clause title="Decisions by computer">
        <p>We don't make decisions about you by computer alone, and we don't build profiles of you. Two things do happen by themselves: a booking request ends if the salon doesn't answer in time, and a complaint goes to Glamora's team if the salon doesn't answer it in time.</p>
      </Clause>

      <Clause title="What you can ask for">
        <Points>
          <li>A copy of what we have about you.</li>
          <li>To correct or complete it. Your photo you can change yourself in <Link to="/account" className="link-underline">your account</Link>.</li>
          <li>To delete it, or to close your account.</li>
          <li>To stop using it, where we rely on our own interest, as listed above.</li>
        </Points>
        <p>
          Write to <PrivacyEmail /> from the email address of your account. It costs nothing. We answer within one month. If we need longer, we tell you
          why within that month, and it takes three months at most. If we say no, we tell you the reason, and you can appeal to the authority below.
        </p>
      </Clause>

      <Clause title="If you are not happy with us">
        <p>
          Please tell us first, so we can put it right. You can also complain to the Data Protection Authority of Sri Lanka: First Floor, Block 5,
          BMICH, Bauddhaloka Mawatha, Colombo 07, <a href="mailto:info@dpa.gov.lk" className="link-underline">info@dpa.gov.lk</a>.
        </p>
      </Clause>

      <Clause title="Children">
        <p>Accounts are for people of 16 and over. A parent or guardian can book for a child.</p>
      </Clause>

      <Clause title="Changes to this notice">
        <p>When we change this notice, we put the new text here with a new date at the top.</p>
      </Clause>
    </LegalPage>
  );
}

function Reason({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-ash">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}
