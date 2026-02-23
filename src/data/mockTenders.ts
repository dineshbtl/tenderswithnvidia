export type TenderStatus = 'new' | 'interested' | 'applied' | 'junk';
export type TenderTier = 'gold' | 'diamond';

export interface TenderSource {
  id: string;
  name: string;
  shortName: string;
  url: string;
  tier: TenderTier;
  active: boolean;
}

export interface Tender {
  id: string;
  title: string;
  organization: string;
  source: string;
  sourceId: string;
  publishDate: string;
  closingDate: string;
  value: string;
  location: string;
  category: string;
  status: TenderStatus;
  keywords: string[];
  description: string;
  tenderUrl: string;
}

export const TENDER_SOURCES: TenderSource[] = [
  { id: 'cppp', name: 'Central Public Procurement Portal', shortName: 'CPPP', url: 'https://eprocure.gov.in/eprocure/app', tier: 'gold', active: true },
  { id: 'etenders', name: 'eTenders Gov', shortName: 'eTenders', url: 'https://etenders.gov.in/eprocure/app', tier: 'gold', active: true },
  { id: 'gem', name: 'Government e-Marketplace', shortName: 'GeM', url: 'https://gem.gov.in', tier: 'diamond', active: true },
  { id: 'tendertiger', name: 'Tender Tiger', shortName: 'TenderTiger', url: 'https://www.tendertiger.com', tier: 'gold', active: true },
  { id: 'ireps', name: 'Indian Railways IREPS', shortName: 'IREPS', url: 'https://ireps.gov.in', tier: 'diamond', active: true },
  { id: 'bhel', name: 'BHEL eProcurement', shortName: 'BHEL', url: 'https://bhel.abcprocure.com', tier: 'gold', active: true },
  { id: 'isro', name: 'ISRO eProcurement', shortName: 'ISRO', url: 'https://eprocure.isro.gov.in', tier: 'gold', active: true },
  { id: 'ntpc', name: 'NTPC Limited', shortName: 'NTPC', url: 'https://eprocurentpc.nic.in/nicgep/app', tier: 'gold', active: true },
  { id: 'ongc', name: 'ONGC Tenders', shortName: 'ONGC', url: 'https://tenders.ongc.co.in', tier: 'gold', active: true },
  { id: 'iocl', name: 'Indian Oil Corporation', shortName: 'IOCL', url: 'https://iocletenders.nic.in/nicgep/app', tier: 'gold', active: true },
  { id: 'hal', name: 'Hindustan Aeronautics', shortName: 'HAL', url: 'https://eproc.hal-india.co.in', tier: 'diamond', active: true },
  { id: 'sail', name: 'SAIL India Limited', shortName: 'SAIL', url: 'https://sailtenders.co.in', tier: 'gold', active: true },
  { id: 'gail', name: 'GAIL India', shortName: 'GAIL', url: 'https://etender.gail.co.in', tier: 'gold', active: true },
  { id: 'bpcl', name: 'Bharat Petroleum', shortName: 'BPCL', url: 'https://econnect.bpcl.in', tier: 'gold', active: true },
  { id: 'hpcl', name: 'Hindustan Petroleum', shortName: 'HPCL', url: 'https://etender.hpcl.co.in', tier: 'gold', active: true },
  { id: 'nmdc', name: 'NMDC Limited', shortName: 'NMDC', url: 'https://www.nmdc.co.in/nmdctender', tier: 'gold', active: true },
  { id: 'coalindia', name: 'Coal India Limited', shortName: 'CIL', url: 'https://coalindiatenders.nic.in/nicgep/app', tier: 'gold', active: true },
  { id: 'defence', name: 'Defence Procurement', shortName: 'Defence', url: 'https://defproc.gov.in/nicgep/app', tier: 'gold', active: true },
  { id: 'cpwd', name: 'CPWD eTender', shortName: 'CPWD', url: 'https://etender.cpwd.gov.in', tier: 'gold', active: true },
  { id: 'railtel', name: 'RailTel Corporation', shortName: 'RailTel', url: 'https://railtel.enivida.com', tier: 'gold', active: true },
  { id: 'nbcc', name: 'NBCC India', shortName: 'NBCC', url: 'https://nbcc.enivida.com', tier: 'gold', active: true },
  { id: 'bel', name: 'Bharat Electronics', shortName: 'BEL', url: 'https://eprocurebel.co.in/nicgep/app', tier: 'gold', active: true },
  { id: 'powergrid', name: 'Powergrid PRANIT', shortName: 'Powergrid', url: 'https://etender.powergrid.in', tier: 'gold', active: true },
  { id: 'mmrda', name: 'MMRDA Maharashtra', shortName: 'MMRDA', url: 'https://etendermmrda.maharashtra.gov.in', tier: 'gold', active: true },
  { id: 'lnt', name: 'L&T SUFIN', shortName: 'L&T', url: 'https://lntsufin.com', tier: 'diamond', active: true },
  { id: 'tataprojects', name: 'TATA Projects', shortName: 'TATA', url: 'https://procurement.tataprojects.com', tier: 'diamond', active: true },
  { id: 'gmr', name: 'GMR Group', shortName: 'GMR', url: 'https://procurement.gmrgroup.in', tier: 'gold', active: true },
  { id: 'bial', name: 'Bengaluru Airport', shortName: 'BIAL', url: 'https://www.bialtenders.com', tier: 'gold', active: true },
  { id: 'gsl', name: 'Goa Shipyard', shortName: 'GSL', url: 'https://eprocuregsl.nic.in/nicgep/app', tier: 'gold', active: true },
  { id: 'mdl', name: 'Mazagon Dock', shortName: 'MDL', url: 'https://eprocuremdl.nic.in/nicgep/app', tier: 'gold', active: true },
];

const categories = ['CCTV & Surveillance', 'IT Infrastructure', 'Security Systems', 'Networking', 'Software', 'Construction', 'Electrical', 'Consulting', 'AMC & Maintenance', 'Supply & Installation'];
const locations = ['New Delhi', 'Mumbai', 'Bengaluru', 'Chennai', 'Hyderabad', 'Kolkata', 'Ahmedabad', 'Pune', 'Jaipur', 'Lucknow', 'Bhopal', 'Chandigarh', 'Thiruvananthapuram', 'Bhubaneswar', 'Guwahati', 'Pan India'];

function randomDate(start: Date, end: Date): string {
  const d = new Date(start.getTime() + Math.random() * (end.getTime() - start.getTime()));
  return d.toISOString().split('T')[0];
}

function generateTender(index: number): Tender {
  const src = TENDER_SOURCES[index % TENDER_SOURCES.length];
  const titles = [
    `Supply & Installation of CCTV Surveillance System at ${locations[index % locations.length]}`,
    `Annual Maintenance Contract for IP Camera Network - Phase ${index % 5 + 1}`,
    `Procurement of Network Video Recorders and Accessories`,
    `Design, Supply & Commissioning of Integrated Security System`,
    `Installation of Access Control & Biometric Systems`,
    `Supply of IT Infrastructure including Servers and Storage`,
    `Turnkey Solution for Video Analytics and Surveillance`,
    `Empanelment of Vendors for CCTV Systems`,
    `Rate Contract for Security Equipment Supply`,
    `Smart City Surveillance Project - ${locations[index % locations.length]}`,
    `Data Center Infrastructure Upgrade and Maintenance`,
    `Supply of Fiber Optic Cables and Networking Equipment`,
    `Solar Power Plant Installation - ${index * 10 + 50} MW`,
    `ERP Implementation and Customization Services`,
    `Civil Construction Works for Office Building`,
  ];
  const values = ['₹15,00,000', '₹42,50,000', '₹1,25,00,000', '₹8,75,000', '₹2,30,00,000', '₹55,00,000', '₹3,50,00,000', '₹18,00,000', '₹95,00,000', '₹6,20,00,000', 'Not Disclosed'];
  const statuses: TenderStatus[] = ['new', 'new', 'new', 'interested', 'applied', 'junk'];
  const allKeywords = ['CCTV', 'surveillance', 'IP camera', 'NVR', 'security', 'access control', 'biometric', 'networking', 'fiber optic', 'server', 'AMC', 'smart city', 'analytics'];

  return {
    id: `TND-${String(index + 1).padStart(5, '0')}`,
    title: titles[index % titles.length],
    organization: src.name,
    source: src.shortName,
    sourceId: src.id,
    publishDate: randomDate(new Date('2025-12-01'), new Date('2026-02-20')),
    closingDate: randomDate(new Date('2026-02-25'), new Date('2026-04-30')),
    value: values[index % values.length],
    location: locations[index % locations.length],
    category: categories[index % categories.length],
    status: statuses[index % statuses.length],
    keywords: [allKeywords[index % allKeywords.length], allKeywords[(index + 3) % allKeywords.length]],
    description: `Tender for ${titles[index % titles.length].toLowerCase()}. Interested parties may submit their bids through the official portal.`,
    tenderUrl: src.url,
  };
}

export const MOCK_TENDERS: Tender[] = Array.from({ length: 48 }, (_, i) => generateTender(i));

export const DEFAULT_KEYWORDS = [
  'CCTV', 'surveillance', 'security camera', 'IP camera', 'NVR', 'DVR',
  'access control', 'biometric', 'video analytics', 'intrusion detection',
  'perimeter security', 'boom barrier', 'bollard', 'turnstile',
];
