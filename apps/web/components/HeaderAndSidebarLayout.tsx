
"use client";
import { useState, useEffect, Suspense } from 'react';
import Header from './header';
import Sidebar from './sidebar';
import BottomNav from './BottomNav';
import { ListTodo, Home, Settings, BookOpen, User, CalendarDays, MessageCircle, GraduationCap } from 'lucide-react';
import { MissionHost } from './game/MissionPlayer';
import { useUnreadMessages } from '@/lib/messages';
import { Users, Route as RouteIcon } from 'lucide-react';
import type { ReactNode } from "react";
import type { AppView } from './ViewSwitch';
import { defaultNavItems } from './sidebar';

const playerHome = { href: '/dashboard', icon: Home, label: 'Home', alsoActive: ['/player/team'] };
const playerTodos = { href: '/todos', icon: ListTodo, label: 'To-dos' };
const playerLessons = { href: '/player/lessons', icon: GraduationCap, label: 'Lessons', alsoActive: ['/player/queue'] };
const playerJourneys = {
  href: '/player',
  icon: RouteIcon,
  label: 'Journeys',
  exclude: ['/player/team', '/player/lessons', '/player/queue'],
};

export default function HeaderAndSidebarLayout({
  children,
  user,
  role,
  view,
}: {
  children: ReactNode;
  user: { firstName: string; lastName: string; email?: string; profileImage?: string };
  role?: string;
  /** Coaches: current view (coach or own player app). */
  view?: AppView;
}) {
 const [expanded,setExpanded]=useState(false);
 useEffect(() => {
   const handleKeyDown = (e: KeyboardEvent) => {
     if (e.key === 'Escape' && expanded) setExpanded(false);
   };
   document.addEventListener('keydown', handleKeyDown);
   return () => document.removeEventListener('keydown', handleKeyDown);
 }, [expanded]);

 const isCoach = role === 'COACH' || role === 'ADMIN';
 const chatRole = isCoach || role === 'PLAYER';
 const unread = useUnreadMessages();
 const unreadCount = chatRole ? unread?.total ?? 0 : 0;
 const navItems = isCoach
   ? [
       { href: '/dashboard', icon: Home, label: 'Home' },
       { href: '/teams', icon: Users, label: 'Teams', mobile: 'more' as const },
       { href: '/calendar', icon: CalendarDays, label: 'Calendar' },
       { href: '/todos', icon: ListTodo, label: 'To-dos' },
       { href: '/messages', icon: MessageCircle, label: 'Messages', badge: unreadCount },
       { href: '/coach/lessons', icon: BookOpen, label: 'Lessons' },
       { href: '/coach/journeys', icon: RouteIcon, label: 'Journeys' },
       { href: '/settings', icon: Settings, label: 'Settings', mobile: 'more' as const },
     ]
   : role === 'PLAYER'
   ? [
       playerHome,
       playerTodos,
       playerLessons,
       playerJourneys,
       { href: '/calendar', icon: CalendarDays, label: 'Calendar' },
       { href: '/messages', icon: MessageCircle, label: 'Chat', badge: unreadCount },
       { href: '/me', icon: User, label: 'Me', alsoActive: ['/settings', '/rounds', '/videos'] },
     ]
   : defaultNavItems;
 // Players on the phone: Home sits in the middle of the tab bar,
 // their own to-dos and lessons on the left, everything else on the right.
 const mobileNavItems =
   role === 'PLAYER'
     ? [navItems[1], navItems[2], navItems[3], navItems[0], ...navItems.slice(4)]
     : navItems;

 return (
  <div className='flex flex-col h-[100dvh]'>
    <Header user={user} view={view} onToggleSidebar={() => setExpanded(p => !p)} />
    <div className='flex flex-row flex-1 overflow-hidden'>
      {/* Desktop sidebar – hidden on mobile */}
      <div className="hidden md:block">
        <Sidebar expanded={expanded} toggleSidebar={() => setExpanded(p => !p)} navItems={navItems} />
      </div>

      {/* Mobile drawer overlay */}
      {expanded && (
        <div className="md:hidden fixed inset-0 z-40 flex" role="dialog" aria-modal="true">
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setExpanded(false)}
            aria-hidden="true"
          />
          <div className="relative z-50 w-64 bg-green-50 h-full shadow-xl">
            <Sidebar expanded={true} toggleSidebar={() => setExpanded(false)} navItems={navItems} />
          </div>
        </div>
      )}

      {/* Main content — extra bottom padding on mobile for bottom nav.
          --bottom-nav-height is defined in globals.css as 3.5rem + safe-area-inset-bottom */}
      <main className='flex-1 overflow-auto bg-gray-50 p-4 pb-[calc(var(--bottom-nav-height)+1rem)] md:pb-4'>
        {children}
      </main>
    </div>

    {/* Mobile bottom tab bar */}
    <BottomNav navItems={mobileNavItems} />
    {role === 'PLAYER' ? (
      <Suspense fallback={null}>
        <MissionHost />
      </Suspense>
    ) : null}
  </div>
 );
}
