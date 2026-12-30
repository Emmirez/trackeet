import PageTitle from "../../components/PageTitle.jsx";
import CustomDomainTab from "./CustomDomainTab.jsx";

export default function DomainPage() {
  return (
    <div className="space-y-5 animate-fade-in">
      <PageTitle>Custom Domain</PageTitle>
      <CustomDomainTab />
    </div>
  );
}