import type { Metadata } from "next";
import LegalPage from "@/_components/ui/LegalPage";

export const metadata: Metadata = { title: "Privacy Policy | NOVA" };

export default function Privacy() {
  return (
    <LegalPage
      title="Privacy Policy"
      updated="16 December 2026"
      intro="This policy explains what personal information NOVA collects, why we need it, how we protect it and the choices you have."
      sections={[
        {
          heading: "What we collect",
          body: [
            "Account details: your name, email address, mobile number and password. Your password is stored only as a one-way hash.",
            "Identity details: your national ID number, which we need to verify who you are. It is encrypted when stored, and the app only ever shows the last four digits.",
            "Financial activity: your wallet balance, transactions, linked cards (we keep only a token, the card brand, the last four digits and the expiry date) and the bank details you give us for withdrawals.",
            "Support and security records: complaints you submit, and the sign-in and security events on your account.",
          ],
        },
        {
          heading: "Why we use it",
          body: [
            "To run your wallet, process transactions, send you codes and notifications, and answer your requests.",
            "To verify your identity, prevent fraud and meet financial regulations that apply to us.",
          ],
        },
        {
          heading: "Who can see it",
          body: [
            "Only you and the people authorised to operate and protect the service. When you send money, the recipient sees your name and the amount; they never see your balance, phone number or ID.",
            "We share information with service providers that help us run NOVA, such as payment, bank, SMS and identity-verification partners, and only as much as they need. We share it with authorities when the law requires.",
          ],
        },
        {
          heading: "How we protect it",
          body: [
            "Sensitive data is encrypted, access is restricted, and important actions on accounts are logged for auditing. We never store your full card number or security code.",
          ],
        },
        {
          heading: "How long we keep it",
          body: [
            "We keep account and transaction records for as long as your account is open and for the period financial regulations require afterwards.",
          ],
        },
        {
          heading: "Your choices",
          body: [
            "You can view and update your name, email and nova.me handle in Profile, and manage alerts and two-factor sign-in in Security.",
            "To ask about your data or to close your account, send a request from the Help page.",
          ],
        },
      ]}
    />
  );
}
