import {
  ArrowLeft, ArrowUp, ArrowUpRight, Delete, BarChart3, Bell, Bookmark,
  BriefcaseBusiness, Check, ChevronDown, CircleDollarSign, Clock3, Copy,
  Crown, ExternalLink, EyeOff, Flame, Grid2X2, Heart, Languages, LayoutGrid,
  Lock, Mail, Menu, MessageSquare, Mic, Moon, Newspaper, PackageOpen, Play,
  Plus, RefreshCw, ScanSearch, Search, Send, Settings, Share2, ShieldAlert,
  Snowflake, Sparkles, Star, Sun, Tags, ThumbsDown, ThumbsUp, Trash2,
  Trophy, UserRound, UsersRound, Volume2, VolumeX, WandSparkles, X, Zap,
} from 'lucide-react'
import type { LucideIcon, LucideProps } from 'lucide-react'

type P = LucideProps

const icon = (Glyph: LucideIcon) => function ScoutIcon(props: P) {
  return <Glyph aria-hidden="true" focusable="false" strokeWidth={1.85} {...props} />
}

export const IconBolt = icon(Zap)
export const IconGrid = icon(LayoutGrid)
export const IconNews = icon(Newspaper)
export const IconFx = icon(WandSparkles)
export const IconTrophy = icon(Trophy)
export const IconUser = icon(UserRound)
export const IconBell = icon(Bell)
export const IconGear = icon(Settings)
export const IconBookmark = icon(Bookmark)
export const IconChart = icon(BarChart3)
export const IconCoins = icon(CircleDollarSign)
export const IconBriefcase = icon(BriefcaseBusiness)
export const IconTags = icon(Tags)
export const IconClock = icon(Clock3)
export const IconUsers = icon(UsersRound)
export const IconStar = icon(Star)
export const IconBackspace = icon(Delete)
export const IconCatLogo = icon(ScanSearch)
export const IconFire = icon(Flame)
export const IconCheck = icon(Check)
export const IconX = icon(X)
export const IconLock = icon(Lock)
export const IconArrowUp = icon(ArrowUp)
export const IconArrowUpRight = icon(ArrowUpRight)
export const IconShield = icon(ShieldAlert)
export const IconMessage = icon(MessageSquare)
export const IconSnowflake = icon(Snowflake)
export const IconPulse = icon(ScanSearch)
export const IconExternal = icon(ExternalLink)
export const IconSearch = icon(Search)
export const IconSparkle = icon(Sparkles)
export const IconRefresh = icon(RefreshCw)
export const IconBack = icon(ArrowLeft)
export const IconShare = icon(Share2)
export const IconEyeOff = icon(EyeOff)
export const IconPlus = icon(Plus)
export const IconTrash = icon(Trash2)
export const IconMenu = icon(Menu)
export const IconChevron = icon(ChevronDown)
export const IconMail = icon(Mail)
export const IconPlay = icon(Play)
export const IconMic = icon(Mic)
export const IconVolume = icon(Volume2)
export const IconVolumeOff = icon(VolumeX)
export const IconCopy = icon(Copy)
export const IconLike = icon(ThumbsUp)
export const IconDislike = icon(ThumbsDown)
export const IconCornerArrow = icon(ArrowUpRight)
export const IconSun = icon(Sun)
export const IconMoon = icon(Moon)

// Named semantic exports for new work.
export const IconSend = icon(Send)
export const IconCrown = icon(Crown)
export const IconPackage = icon(PackageOpen)
export const IconLanguage = icon(Languages)
export const IconHeart = icon(Heart)
export const IconMiniGrid = icon(Grid2X2)
