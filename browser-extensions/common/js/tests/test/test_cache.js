// See test_challenges.js for an explanation of how these libraries are loaded for testing

const { JSDOM } = require('jsdom');
const jsdom = new JSDOM('<html/>');

const { window } = jsdom;
const { document } = window;
global.window = window;
global.document = document;

const $ = global.jQuery = require('../../../../../js/lib/third-party/jquery/jquery-3.6.0.js');
global.$ = $

// The libraries look for the browser's extension API when they are loaded
global.browser = { runtime: { getURL: path => path } }

const fs = require('fs')
const path = require('path')
var rewire = require('rewire')
var assert = require('assert');

var cache = rewire('../../lib/cache.js')
var challenges = rewire('../../lib/challenges.js')
challenges.__set__('browserAPI', global.browser)

const FLAGS_DIR = path.join(__dirname, '../../../../../images/flags/twemoji/png')

function getEvent(id, eventname, EventShortName, countrycode, coordinates, seriesid = 1) {
    return {
        id,
        geometry: { type: "Point", coordinates },
        properties: { eventname, EventShortName, countrycode, seriesid }
    }
}

// A cut down version of events.json
function getEventsData() {
    return {
        countries: {
            "54": { url: "www.parkrun.lt", bounds: [20.9415, 53.8968, 26.8355, 56.4504] },
            "85": { url: "www.parkrun.co.za", bounds: [16.4519, -34.8342, 32.945, -22.125] },
            "97": { url: "www.parkrun.org.uk", bounds: [-8.61772, 49.9029, 1.76891, 59.3608] }
        },
        events: {
            features: [
                getEvent(1, "bushy", "Bushy Park", 97, [-0.335791, 51.410992]),
                getEvent(1312, "jersey", "Jersey", 97, [-2.204124, 49.195026]),
                getEvent(2529, "capepembrokelighthouse", "Cape Pembroke Lighthouse", 97, [-57.757716, -51.683211]),
                getEvent(3837, "gibraltarbotanicalgardens", "Gibraltar Botanical Gardens", 97, [-5.350774, 36.131942]),
                getEvent(3907, "plantationforest", "Plantation Forest", 97, [-5.724605, -15.953474]),
                getEvent(3968, "festivalgreen", "Festival Green", 97, [-81.375216, 19.32093]),
                getEvent(1656, "mbabane", "Mbabane", 85, [31.144017, -26.318875]),
                getEvent(3091, "manzini", "Manzini", 85, [31.398758, -26.487763]),
                getEvent(1657, "swakopmund", "Swakopmund", 85, [14.528015, -22.666375]),
                getEvent(1808, "walvisbay", "Walvis Bay", 85, [14.481783, -22.977195]),
                getEvent(2441, "windhoek", "Windhoek", 85, [17.074891, -22.618415]),
                getEvent(2210, "pietretief", "Piet Retief", 85, [30.813792, -26.996714]),
                getEvent(9001, "somewhereinlithuania", "Somewhere In Lithuania", 54, [25.28, 54.68])
            ]
        }
    }
}

function parseEvents(eventsData) {
    const data = { events: {}, countries: {} }
    cache.__get__('parse_events')(data, eventsData)
    return data
}

describe("cache", function() {

    describe("parse_events", function() {

        const expectedEvents = {
            "UK": ["Bushy Park", "Jersey"],
            "Falkland Islands": ["Cape Pembroke Lighthouse"],
            "Gibraltar": ["Gibraltar Botanical Gardens"],
            "Saint Helena": ["Plantation Forest"],
            "Cayman Islands": ["Festival Green"],
            "South Africa": ["Piet Retief"],
            "Eswatini": ["Mbabane", "Manzini"],
            "Namibia": ["Swakopmund", "Walvis Bay", "Windhoek"],
            "Lithuania": ["Somewhere In Lithuania"]
        }

        Object.entries(expectedEvents).forEach(([countryName, eventNames]) => {
            it(`should put the right events in ${countryName}`, function() {
                const data = parseEvents(getEventsData())
                const country = data.countries[countryName]
                assert.deepEqual(country.child_event_names, eventNames)
                eventNames.forEach(eventName => {
                    assert.equal(data.events[eventName].country_name, countryName)
                    assert.equal(data.events[eventName].country_id, country.id)
                })
            })
        })

        it("should use the website of the parent country for a sub-country", function() {
            const data = parseEvents(getEventsData())
            assert.equal(data.countries["Namibia"].url, "www.parkrun.co.za")
            assert.equal(data.countries["Gibraltar"].url, "www.parkrun.org.uk")
        })

        it("should have sub-country bounds that contain all of their events", function() {
            const data = parseEvents(getEventsData())
            Object.keys(cache.__get__('SUB_COUNTRIES')).forEach(id => {
                const country = data.countries[cache.__get__('getCountryNameFromId')(id)]
                const [west, south, east, north] = country.bounds
                assert.ok(country.child_event_names.length > 0, `${country.name} has no events`)
                country.child_event_names.forEach(eventName => {
                    const { lat, lon } = data.events[eventName]
                    assert.ok(west < lon && lon < east && south < lat && lat < north, `${eventName} is outside ${country.name}`)
                })
            })
        })

        it("should not add a sub-country if the parent country is not present", function() {
            const eventsData = getEventsData()
            delete eventsData.countries["85"]
            eventsData.events.features = eventsData.events.features.filter(e => e.properties.countrycode != 85)
            const data = parseEvents(eventsData)
            assert.ok(!("Namibia" in data.countries))
            assert.ok("Gibraltar" in data.countries)
        })

    })

    describe("country flags", function() {

        it("should have a flag image for every country", function() {
            const data = parseEvents(getEventsData())
            Object.keys(data.countries).forEach(countryName => {
                const flagSrc = challenges.__get__('get_flag_image_src')(countryName)
                assert.notEqual(flagSrc, "/images/flags/flag-unknown.png", `${countryName} has no flag`)
                assert.ok(fs.existsSync(path.join(FLAGS_DIR, path.basename(flagSrc))), `${flagSrc} does not exist`)
            })
        })

    })

})
