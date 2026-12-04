/**
 * Timmy calendar bridge. Runs on Timmy's Google account and returns calendar events as JSON
 * to the Timmy app, only when the request carries the secret key.
 *
 * Setup (see SETUP.md, step 4):
 *   1. Run setup() once from the editor and approve access. Copy the key it logs.
 *   2. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone.
 */

function setup() {
  var props = PropertiesService.getScriptProperties();
  var key = props.getProperty('KEY');
  if (!key) {
    key = Utilities.getUuid() + Utilities.getUuid().replace(/-/g, '');
    props.setProperty('KEY', key);
  }
  CalendarApp.getDefaultCalendar(); // triggers the permission prompt
  Logger.log('Your CALENDAR_BRIDGE_KEY is: ' + key);
}

function doGet(e) {
  var p = (e && e.parameter) || {};
  var key = PropertiesService.getScriptProperties().getProperty('KEY');
  if (!key || p.key !== key) return json_({ error: 'unauthorized' });

  var tz = Session.getScriptTimeZone();
  var from = parseDay_(p.from) || startOfToday_();
  var to = parseDay_(p.to) || new Date(from.getTime() + 7 * 864e5);
  to = new Date(to.getTime() + 864e5); // make "to" inclusive
  if (to - from > 62 * 864e5) return json_({ error: 'range too long' });

  var events = [];
  CalendarApp.getAllCalendars().forEach(function (cal) {
    if (cal.isHidden() || !cal.isSelected()) return;
    cal.getEvents(from, to).forEach(function (ev) {
      var s = ev.getStartTime(), en = ev.getEndTime();
      events.push({
        id: ev.getId() + '@' + s.getTime(),
        title: ev.getTitle() || '(no title)',
        start: s.toISOString(),
        end: en.toISOString(),
        day: Utilities.formatDate(s, tz, 'yyyy-MM-dd'),
        allDay: ev.isAllDayEvent(),
        location: ev.getLocation() || '',
        calendar: cal.getName(),
        color: cal.getColor()
      });
    });
  });
  events.sort(function (a, b) { return a.start < b.start ? -1 : 1; });
  return json_({ events: events, timeZone: tz });
}

function parseDay_(s) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
}
function startOfToday_() { var d = new Date(); d.setHours(0, 0, 0, 0); return d; }
function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
