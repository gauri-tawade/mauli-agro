export interface PinLocation {
  district: string;
  taluka: string;
}

const PIN_PREFIX_MAP: Record<string, PinLocation> = {
  '431512': { district: 'Hingoli', taluka: 'Vasmat' },
  '431513': { district: 'Hingoli', taluka: 'Hingoli' },
  '431701': { district: 'Hingoli', taluka: 'Kalamnuri' },
  '431702': { district: 'Hingoli', taluka: 'Aundha Nagnath' },
  '431601': { district: 'Nanded', taluka: 'Nanded' },
  '431602': { district: 'Nanded', taluka: 'Nanded' },
  '431401': { district: 'Parbhani', taluka: 'Parbhani' },
  '416416': { district: 'Sangli', taluka: 'Sangli' },
  '416410': { district: 'Sangli', taluka: 'Miraj' },
  '411001': { district: 'Pune', taluka: 'Pune City' },
  '411037': { district: 'Pune', taluka: 'Market Yard' },
  '400705': { district: 'Navi Mumbai', taluka: 'APMC Vashi' },
  '440001': { district: 'Nagpur', taluka: 'Nagpur' },
  '431001': { district: 'Chh. Sambhajinagar', taluka: 'Aurangabad' },
  '422001': { district: 'Nashik', taluka: 'Nashik' },
  '416001': { district: 'Kolhapur', taluka: 'Kolhapur' },
  '444001': { district: 'Akola', taluka: 'Akola' },
  '445001': { district: 'Yavatmal', taluka: 'Yavatmal' },
  '638001': { district: 'Erode', taluka: 'Erode' },
  '636001': { district: 'Salem', taluka: 'Salem' },
};

export function lookupPincode(pin: string): PinLocation | null {
  const clean = pin.replace(/\D/g, '');
  if (clean.length !== 6) return null;
  if (PIN_PREFIX_MAP[clean]) return PIN_PREFIX_MAP[clean];
  if (clean.startsWith('4315')) return { district: 'Hingoli', taluka: 'Vasmat / Hingoli' };
  if (clean.startsWith('4316')) return { district: 'Nanded', taluka: 'Nanded' };
  if (clean.startsWith('4314')) return { district: 'Parbhani', taluka: 'Parbhani' };
  if (clean.startsWith('4164')) return { district: 'Sangli', taluka: 'Sangli' };
  if (clean.startsWith('411')) return { district: 'Pune', taluka: 'Pune' };
  if (clean.startsWith('400')) return { district: 'Mumbai', taluka: 'Mumbai / Vashi' };
  if (clean.startsWith('440')) return { district: 'Nagpur', taluka: 'Nagpur' };
  return null;
}
