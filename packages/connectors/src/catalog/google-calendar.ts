import { GOOGLE_CHECKED_AT, googleHelp, googleMethods } from './google.js';
import type { CatalogEntry, ToolInput, ToolRule } from './types.js';

const read = (label: string): ToolRule => ({ label, risk: 'none' });

/** 참석자가 있으면 초대 메일이 나갑니다. */
const invites = (input: ToolInput) =>
  Object.entries(input).some(
    ([key, value]) =>
      /attendee|guest|notif|sendupdates/i.test(key) &&
      value !== undefined &&
      value !== null &&
      value !== false &&
      !(Array.isArray(value) && value.length === 0),
  );

export const googleCalendar: CatalogEntry = {
  id: 'google-calendar',
  name: 'Google Calendar',
  category: '일정',
  description: '일정을 찾아보고, 새 일정을 만들고 고칩니다.',
  recommended: true,
  methods: googleMethods('calendar', [
    'calendar.calendarlist.readonly',
    'calendar.events.freebusy',
    'calendar.events.readonly',
    'calendar.events',
  ]),
  abilities: {
    read: ['일정 찾기와 보기', '빈 시간 찾기'],
    ask: ['일정 만들기와 고치기', '초대에 답하기', '일정 지우기'],
  },
  tools: {
    list_events: read('Calendar에서 일정을 보는 중'),
    search_events: read('Calendar에서 일정을 찾는 중'),
    get_event: read('Calendar에서 일정을 읽는 중'),
    list_calendars: read('Calendar에서 캘린더 목록을 보는 중'),
    suggest_time: read('Calendar에서 빈 시간을 찾는 중'),
    create_event: {
      label: 'Calendar에 일정을 만드는 중',
      title: '일정 만들기',
      risk: (input) => (invites(input) ? 'send' : 'change'),
    },
    update_event: {
      label: 'Calendar의 일정을 고치는 중',
      title: '일정 고치기 (참석자가 있으면 알림이 갈 수 있음)',
      risk: (input) => (invites(input) ? 'send' : 'change'),
    },
    respond_to_event: {
      label: 'Calendar에서 초대에 답하는 중',
      title: '초대에 답하기',
      risk: 'send',
    },
    delete_event: {
      label: 'Calendar에서 일정을 지우는 중',
      title: '일정 지우기 (참석자가 있으면 알림이 갈 수 있음)',
      risk: 'delete',
    },
  },
  fields: {
    summary: '제목',
    description: '설명',
    location: '장소',
    startTime: '시작',
    endTime: '끝',
    attendees: '참석자',
    attendeeEmails: '참석자',
    addedAttendees: '더할 참석자',
    addedAttendeeEmails: '더할 참석자',
    removedAttendeeEmails: '뺄 참석자',
    notificationLevel: '참석자 알림',
    allDay: '하루 종일',
    timeZone: '시간대',
    recurrenceData: '반복',
    visibility: '공개 범위',
    addGoogleMeetUrl: 'Meet 링크 만들기',
    responseStatus: '내 답',
    responseComment: '덧붙이는 글',
    calendarId: '캘린더',
    eventId: '일정 번호',
  },
  bodyFields: ['description'],
  help: googleHelp('Google Calendar'),
  source: {
    url: 'https://developers.google.com/workspace/guides/configure-mcp-servers',
    checkedAt: GOOGLE_CHECKED_AT,
  },
  verifiedAt: '2026-12-29',
};
