import { useEffect, useState } from 'react'
import { supabase } from './supabase'

// Name, bio and other details people choose to show. Email is never stored here.
export type Details = { display_name: string; bio: string; district: string; interests: string[] }
export const INTERESTS = ['Friends', 'Study', 'Writing', 'Books', 'Sports', 'Technology', 'Business', 'Music', 'Travel', 'Islam']
export const DISTRICTS = ['Bagerhat', 'Bandarban', 'Barguna', 'Barishal', 'Bhola', 'Bogura', 'Brahmanbaria', 'Chandpur', 'Chapainawabganj', 'Chattogram', 'Chuadanga', "Cox's Bazar", 'Cumilla', 'Dhaka', 'Dinajpur', 'Faridpur', 'Feni', 'Gaibandha', 'Gazipur', 'Gopalganj', 'Habiganj', 'Jamalpur', 'Jashore', 'Jhalokathi', 'Jhenaidah', 'Joypurhat', 'Khagrachhari', 'Khulna', 'Kishoreganj', 'Kurigram', 'Kushtia', 'Lakshmipur', 'Lalmonirhat', 'Madaripur', 'Magura', 'Manikganj', 'Meherpur', 'Moulvibazar', 'Munshiganj', 'Mymensingh', 'Naogaon', 'Narail', 'Narayanganj', 'Narsingdi', 'Natore', 'Netrokona', 'Nilphamari', 'Noakhali', 'Pabna', 'Panchagarh', 'Patuakhali', 'Pirojpur', 'Rajbari', 'Rajshahi', 'Rangamati', 'Rangpur', 'Satkhira', 'Shariatpur', 'Sherpur', 'Sirajganj', 'Sunamganj', 'Sylhet', 'Tangail', 'Thakurgaon', 'Outside Bangladesh']

export async function getDetails(ids: string[]): Promise<Record<string, Details>> {
  const out: Record<string, Details> = {}
  if (!supabase || !ids.length) return out
  const { data } = await supabase.from('profile_details').select('user_id, display_name, bio, district, interests').in('user_id', ids)
  for (const d of (data ?? []) as (Details & { user_id: string })[]) out[d.user_id] = d
  return out
}

// Display names for a list of people
export function useNames(ids: (string | null | undefined)[]): Record<string, string> {
  const [names, setNames] = useState<Record<string, string>>({})
  const key = Array.from(new Set(ids.filter((x): x is string => Boolean(x)))).sort().join(',')
  useEffect(() => {
    let stop = false
    if (key) getDetails(key.split(',')).then((d) => {
      if (!stop) setNames(Object.fromEntries(Object.entries(d).map(([id, v]) => [id, v.display_name])))
    }).catch(() => {})
    return () => { stop = true }
  }, [key])
  return names
}

export async function saveDetails(userId: string, d: Details) {
  return supabase!.from('profile_details').upsert({
    user_id: userId, display_name: d.display_name.trim(), bio: d.bio.trim(), district: d.district,
    interests: d.interests, updated_at: new Date().toISOString(),
  })
}

export const EMPTY: Details = { display_name: '', bio: '', district: '', interests: [] }

// Male or female: chosen once, private, used by random chat
export type Gender = 'm' | 'f'
export async function getGender(userId: string): Promise<Gender | null> {
  const { data, error } = await supabase!.from('user_gender').select('gender').eq('user_id', userId).maybeSingle()
  if (error) throw error
  return (data?.gender as Gender | undefined) ?? null
}
export async function saveGender(userId: string, gender: Gender) {
  const { error } = await supabase!.from('user_gender').insert({ user_id: userId, gender })
  return error && error.code !== '23505' ? error : null
}
