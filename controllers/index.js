import fs from 'fs';
import path from "path";
import validator from 'validator';

import { writeBackup } from '../utils/backup.js';
import { isPlausibleYear, YEAR_MIN, yearMax, yearRangeMessage } from '../utils/days.js';
import { validTypes, getConnection, getDatabaseFile } from '../utils/database.js';
import { homeVisitRows, refreshMirror, syncLegacyVisit } from '../utils/visits.js';

const maxURLLength = 1024;
const validatorURLOptions = {
  require_protocol: true
};

// home page
export const getHome = ((req, res, next) => {
  let dbData = getConnection().data;
  let scratched = dbData.scratched;

  let unscratchedLists = {};
  let visitLists = {};
  for (let i = 0; i < validTypes.length; i++) {

    // get list of unscratched entities
    unscratchedLists[validTypes[i]] = {};
    for (const [key, value] of Object.entries(dbData[validTypes[i]])) {
      let index = scratched[validTypes[i]].findIndex(x => x.code == key);
      if (index == -1) unscratchedLists[validTypes[i]][key] = value;
    }

    visitLists[validTypes[i]] = homeVisitRows(scratched[validTypes[i]], dbData[validTypes[i]]);
  }

  res.render('index', {
    title: 'Home',
    dbData,
    validTypes,
    parseTypeName,
    unscratchedLists,
    scratchedLists: visitLists
  });
});

// map
export const getMap = ((req, res, next) => {
  let mapType = req.params.mapType;

  if (!validTypes.includes(mapType)) {
    res.status(404).render('error', { status: '404', message: `${req.originalUrl} Not Found` });
  } else {
    let objectList = getConnection().data[mapType];
    let scratchedObjects = getConnection().data.scratched[mapType];

    res.render('map', {
      title: parseTypeName(mapType),
      mapType,
      validTypes,
      objectList,
      scratchedObjects,
      visitLimits: { yearMin: YEAR_MIN, yearMax: yearMax() },
      enableShare: global.ENABLE_SHARE,
      mapSVG: fs.readFileSync(path.join(global.__rootDir, `/public/images/${mapType}.svg`))
    });
  }
});

// view
export const getView = ((req, res, next) => {
  let mapType = req.params.mapType;

  if (!validTypes.includes(mapType)) {
    res.status(404).render('error', { status: '404', message: `${req.originalUrl} Not Found` });
  } else {
    let scratchedObjects = getConnection().data.scratched[mapType];
    let visitRows = homeVisitRows(scratchedObjects, getConnection().data[mapType]);

    res.render('view', {
      title: parseTypeName(mapType),
      mapType,
      validTypes,
      scratchedObjects,
      visitRows,
      mapSVG: fs.readFileSync(path.join(global.__rootDir, `/public/images/${mapType}.svg`))
    });
  }
});

// scratch endpoint
export const postScratch = (async (req, res, next) => {

  if (global.LOG_LEVEL == 'DEBUG') {
    console.debug(req.body);
  }

  // trim surrounding whitespace
  if (typeof req.body.year === 'string') req.body.year = req.body.year.trim();
  if (typeof req.body.url === 'string') req.body.url = req.body.url.trim();

  if (Object.keys(req.body).length !== 5) {
    // body attribute count
    return res.status(422).json({ status: 422, message: 'Invalid attir length' });
  } else if (typeof req.body.type !== 'string' || typeof req.body.code !== 'string' || typeof req.body.scratch !== 'boolean' || typeof req.body.year !== 'string' || typeof req.body.url !== 'string') {
    // body attribute data types
    return res.status(422).json({ status: 422, message: 'Invalid data type' });
  } else if (req.body.type.length > 30) {
    // scratch type length
    return res.status(422).json({ status: 422, message: 'Invalid object length' });
  } else if (!validTypes.includes(req.body.type)) {
    // scratch type
    return res.status(422).json({ status: 422, message: 'Invalid object type' });
  } else if (req.body.code.length < 1 || req.body.code.length > 3) {
    // country/state code length
    return res.status(422).json({ status: 422, message: 'Invalid code length' });
  } else if (req.body.year.length > 4) {
    // year length
    return res.status(422).json({ status: 422, message: 'Invalid year length' });
  } else if (req.body.year.length > 0 && !isValidYear(req.body.year)) {
    // year only contains numbers
    return res.status(422).json({ status: 422, message: 'Invalid year' });
  } else if (req.body.year.length > 0 && !isPlausibleYear(req.body.year)) {
    return res.status(422).json({ status: 422, message: yearRangeMessage() });
  } else if (req.body.url.length > maxURLLength) {
    // url length
    return res.status(422).json({ status: 422, message: 'Invalid url length' });
  } else if (req.body.url.length > 0 && !validator.isURL(req.body.url, validatorURLOptions)) {
    // check URL validity
    return res.status(422).json({ status: 422, message: 'Invalid url' });
  } else {
    // check that the country/state code exists
    if (!(req.body.code.toUpperCase() in getConnection().data[req.body.type])) {
      return res.status(422).json({ status: 422, message: 'Invalid object code' });
    }

    let sanitizedUrl = sanitizeInput(req.body.url);

    let scratched = getConnection().data.scratched;

    // new scratch
    if (req.body.scratch) {
      // check if already scratched
      let exists = false;
      let existsIndex = null;

      for (let i=0; i < scratched[req.body.type].length; i++) {
        if (scratched[req.body.type][i].code.toUpperCase() == req.body.code.toUpperCase()) {
          exists = true;
          existsIndex = i;
        }
      }
      if (exists) {
        const entry = scratched[req.body.type][existsIndex];
        const visits = Array.isArray(entry.visits) ? entry.visits : [];
        const locked = visits.length > 1 || visits.some((visit) => visit && (visit.start || visit.end));
        if (locked) {
          refreshMirror(entry);
        } else {
          entry.year = req.body.year;
          entry.url = sanitizedUrl;
          syncLegacyVisit(entry);
        }
      } else {
        // add new scratch
        const entry = {
          'code': req.body.code.toUpperCase(),
          'year': req.body.year || '',
          'url': sanitizedUrl || ''
        };
        syncLegacyVisit(entry);
        scratched[req.body.type].push(entry);
      }

      getConnection().data.scratched = scratched;
      getConnection().write();
    } else {
      // undo scratch
      let objectIndex = scratched[req.body.type].findIndex(x => x.code == req.body.code.toUpperCase());

      if (objectIndex > -1) {
        writeBackup(getDatabaseFile());
        scratched[req.body.type].splice(objectIndex, 1);

        getConnection().data.scratched = scratched;
        getConnection().write();
      } else {
        return res.status(422).json({ status: 422, message: `Unable to unscratch ${req.body.code.toUpperCase()}` });
      }
    }

    let returnedScratched = getConnection().data.scratched[req.body.type];

    // return the new scratched values
    return res.status(200).json({
      status: 200,
      message: `${req.body.code.toUpperCase()} successfully ${req.body.scratch ? 'scratched' : 'unscratched'}!`,
      scratched: returnedScratched
    });
  }
});

function isValidYear(year) {
  const regex = /^(0|[1-9]\d*)$/;

  return regex.test(year);
}

function parseTypeName(name) {
  let spaced = name.replaceAll('-', ' ');
  let words = spaced.split(' ');

  for (let i = 0; i < words.length; i++) {
    words[i] = words[i][0].toUpperCase() + words[i].substr(1);
  }

  return words.join(' ');
}

function sanitizeInput(string) {
  const map = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#x27;',
    "/": '&#x2F;',
  };
  const reg = /[&<>"'/]/ig;
  return string.replace(reg, (match)=>(map[match]));
}
