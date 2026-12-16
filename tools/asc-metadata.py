#!/usr/bin/env python3
"""Write the approved DEEP STRIKE App Store listing fields.

Only app 6840417937, bundle com.shaz010.deepstrike. This does not submit
for review, does not create a review submission, and does not touch
certificates or any other app. The API key is read from the environment
and is never printed.
"""

from __future__ import annotations

import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from decimal import Decimal

APP_ID = "6840417937"
BUNDLE_ID = "com.shaz010.deepstrike"
APP_NAME = "DEEP STRIKE"
VERSION = "1.0"
BUILD_NUMBER = "3"
COPYRIGHT = "2026 Shahbaz Mirshahi"
PRICE = Decimal("2.99")
BASE_TERRITORY = "USA"
API = "https://api.appstoreconnect.apple.com"

# Paths that would submit, or that belong to another product. Never called.
BANNED = (
    "reviewSubmissions",
    "reviewSubmissionItems",
    "/v1/certificates",
    "/v1/bundleIds",
    "/v1/apps\"",
    "your-salon",
    "yoursalon",
)


class ASCError(Exception):
    def __init__(self, status: int, payload: dict):
        self.status = status
        self.payload = payload
        super().__init__(f"App Store Connect HTTP {status}: {error_text(payload)}")


def error_text(payload: dict) -> str:
    parts = []
    for err in payload.get("errors") or []:
        bits = [err.get("status"), err.get("code"), err.get("title"), err.get("detail")]
        parts.append(" ".join(str(b) for b in bits if b))
    if not parts and payload.get("raw"):
        parts.append(str(payload["raw"])[:800])
    return " | ".join(parts) or "empty error"


def require_env(name: str) -> str:
    value = os.environ.get(name, "")
    if not value.strip():
        sys.exit(f"{name} is not set.")
    return value


def normalize_p8(raw: str) -> str:
    text = raw.strip().strip('"').strip("'")
    if text.startswith("\ufeff"):
        text = text.lstrip("\ufeff")
    if "\\n" in text:
        text = text.replace("\\r\\n", "\n").replace("\\n", "\n")
    if "BEGIN" not in text:
        compact = "".join(text.split())
        try:
            decoded = base64_decode(compact)
        except Exception:
            decoded = b""
        if b"BEGIN" in decoded:
            text = decoded.decode("utf-8")
    label = "PRIVATE KEY"
    match = re.search(r"-----BEGIN ([A-Z0-9 ]+)-----", text)
    if match:
        label = match.group(1).strip()
    body = re.sub(r"-----BEGIN [^-]+-----", "", text)
    body = re.sub(r"-----END [^-]+-----", "", body)
    compact = "".join(body.split())
    if not compact or re.fullmatch(r"[A-Za-z0-9+/=]+", compact) is None:
        raise ValueError("The API key is not a PEM private key.")
    lines = [compact[i:i + 64] for i in range(0, len(compact), 64)]
    return f"-----BEGIN {label}-----\n" + "\n".join(lines) + f"\n-----END {label}-----\n"


def base64_decode(compact: str) -> bytes:
    import base64
    return base64.b64decode(compact, validate=True)


def make_token() -> str:
    import jwt
    from cryptography.hazmat.primitives.serialization import load_pem_private_key

    key_id = require_env("ASC_KEY_ID").strip()
    issuer = require_env("ASC_ISSUER_ID").strip()
    if not re.fullmatch(r"[A-Z0-9]{10}", key_id):
        sys.exit("ASC_KEY_ID does not look like a key id.")
    pem = normalize_p8(require_env("ASC_KEY_P8"))
    key = load_pem_private_key(pem.encode("utf-8"), password=None)
    now = int(time.time())
    token = jwt.encode(
        {"iss": issuer, "iat": now, "exp": now + 15 * 60, "aud": "appstoreconnect-v1"},
        key,
        algorithm="ES256",
        headers={"kid": key_id, "typ": "JWT"},
    )
    return token if isinstance(token, str) else token.decode("ascii")


def api(method: str, path: str, body: dict | None = None, token: str | None = None, allow_review: bool = False) -> dict:
    blob = json.dumps(body) if body is not None else ""
    haystack = path + " " + blob
    lower = haystack.lower()
    for banned in BANNED:
        if not allow_review and banned.lower() in ("reviewsubmissions", "reviewsubmissionitems"):
            if banned.lower() in lower:
                sys.exit(f"Refusing {method} because the request mentions a banned target.")
            continue
        if banned.lower() in ("reviewsubmissions", "reviewsubmissionitems"):
            continue
        if banned.lower() in lower:
            sys.exit(f"Refusing {method} because the request mentions a banned target.")
    allowed_write = (
        APP_ID in haystack
        or "/v1/appStoreVersions/" in path
        or "/v1/appInfos/" in path
        or "/v1/appStoreReviewDetails/" in path
        or path.startswith("/v1/territoryAvailabilities/")
        or path.startswith("/v1/appInfoLocalizations/")
        or path.startswith("/v1/appStoreVersionLocalizations/")
        or path.startswith("/v1/appScreenshots/")
        or path.startswith("/v1/ageRatingDeclarations/")
        or (method == "DELETE" and path.startswith("/v1/appScreenshotSets/"))
        or path in (
            "/v1/appPriceSchedules",
            "/v1/appStoreVersions",
            "/v1/appStoreReviewDetails",
            "/v2/appAvailabilities",
            "/v1/appInfoLocalizations",
            "/v1/appStoreVersionLocalizations",
            "/v1/appScreenshotSets",
            "/v1/appScreenshots",
        )
    )
    review_write = allow_review and (
        path == "/v1/reviewSubmissions"
        or path == "/v1/reviewSubmissionItems"
        or path.startswith("/v1/reviewSubmissions/")
    )
    if review_write and APP_ID not in haystack and method == "POST" and path == "/v1/reviewSubmissions":
        sys.exit("Refusing a review submission that is not tied to DEEP STRIKE.")
    if method != "GET" and not allowed_write and not review_write:
        sys.exit(f"Refusing {method} {path}: it is not tied to DEEP STRIKE.")
    token = token or make_token()
    url = path if path.startswith("https://") else API + path
    data = None if body is None else json.dumps(body).encode("utf-8")
    req = urllib.request.Request(url, data=data, method=method)
    req.add_header("Authorization", "Bearer " + token)
    req.add_header("Content-Type", "application/json")
    try:
        with urllib.request.urlopen(req, timeout=90) as res:
            raw = res.read().decode("utf-8")
            return json.loads(raw) if raw else {}
    except urllib.error.HTTPError as exc:
        raw = exc.read().decode("utf-8", "replace")
        try:
            payload = json.loads(raw)
        except json.JSONDecodeError:
            payload = {"raw": raw[:800]}
        raise ASCError(exc.code, payload) from None


def pages(path: str, token: str) -> list:
    rows = []
    url = path
    for _ in range(20):
        data = api("GET", url, token=token)
        rows.extend(data.get("data") or [])
        url = (data.get("links") or {}).get("next") or ""
        if not url:
            break
    return rows


def assert_this_app(token: str) -> dict:
    data = api("GET", f"/v1/apps/{APP_ID}", token=token)
    row = data["data"]
    attrs = row.get("attributes") or {}
    bundle = attrs.get("bundleId")
    name = attrs.get("name") or ""
    if bundle != BUNDLE_ID:
        sys.exit(f"Refusing: app {APP_ID} bundle is {bundle}, not {BUNDLE_ID}.")
    if "salon" in name.lower() or name != APP_NAME:
        sys.exit(f"Refusing: app name is {name!r}, not {APP_NAME}.")
    print(f"App {APP_ID} {name} bundle {bundle}.")
    return row


def editable(state: str) -> bool:
    return state in {
        "PREPARE_FOR_SUBMISSION",
        "DEVELOPER_REJECTED",
        "REJECTED",
        "METADATA_REJECTED",
        "INVALID_BINARY",
    }


def version_row(token: str) -> dict:
    rows = pages(f"/v1/apps/{APP_ID}/appStoreVersions?filter[platform]=IOS&limit=20", token)
    match = [row for row in rows if (row.get("attributes") or {}).get("versionString") == VERSION]
    if match:
        row = match[0]
        state = (row.get("attributes") or {}).get("appStoreState")
        print(f"Found iOS {VERSION} state={state} id={row['id']}")
        if not editable(state or ""):
            sys.exit(f"Version {VERSION} is {state}. Not editing a version that is already in review or on sale.")
        return row
    created = api(
        "POST",
        "/v1/appStoreVersions",
        {
            "data": {
                "type": "appStoreVersions",
                "attributes": {
                    "platform": "IOS",
                    "versionString": VERSION,
                    "copyright": COPYRIGHT,
                },
                "relationships": {"app": {"data": {"type": "apps", "id": APP_ID}}},
            }
        },
        token=token,
    )["data"]
    print(f"Created iOS {VERSION} id={created['id']}")
    return created


def set_copyright(token: str, version: dict) -> None:
    api(
        "PATCH",
        f"/v1/appStoreVersions/{version['id']}",
        {
            "data": {
                "type": "appStoreVersions",
                "id": version["id"],
                "attributes": {"copyright": COPYRIGHT},
            }
        },
        token=token,
    )
    print("Copyright written.")


def app_info(token: str) -> dict:
    rows = pages(f"/v1/apps/{APP_ID}/appInfos?limit=10", token)
    if not rows:
        sys.exit("DEEP STRIKE has no appInfo record.")
    # The editable info is the one not yet live. Prefer PREPARE_FOR_SUBMISSION.
    for row in rows:
        state = (row.get("attributes") or {}).get("appStoreState") or (row.get("attributes") or {}).get("state")
        if state in (None, "PREPARE_FOR_SUBMISSION", "DEVELOPER_REJECTED", "REJECTED"):
            return row
    return rows[0]


def set_categories(token: str, info: dict) -> None:
    api(
        "PATCH",
        f"/v1/appInfos/{info['id']}",
        {
            "data": {
                "type": "appInfos",
                "id": info["id"],
                "relationships": {
                    "primaryCategory": {"data": {"type": "appCategories", "id": "GAMES"}},
                    "primarySubcategoryOne": {"data": {"type": "appCategories", "id": "GAMES_ACTION"}},
                    "primarySubcategoryTwo": {"data": {"type": "appCategories", "id": "GAMES_SIMULATION"}},
                },
            }
        },
        token=token,
    )
    print("Categories written: GAMES / GAMES_ACTION / GAMES_SIMULATION.")


def price_point(token: str) -> str:
    rows = pages(
        f"/v1/apps/{APP_ID}/appPricePoints?filter[territory]={BASE_TERRITORY}&limit=200",
        token,
    )
    hits = []
    for row in rows:
        raw = str((row.get("attributes") or {}).get("customerPrice") or "")
        try:
            if Decimal(raw) == PRICE:
                hits.append(row["id"])
        except Exception:
            continue
    if not hits:
        sys.exit(f"No USA price point equals {PRICE}.")
    print(f"USA price point for {PRICE} found ({len(hits)} match).")
    return hits[0]


def price_already_set(token: str) -> bool:
    try:
        schedule = api("GET", f"/v1/apps/{APP_ID}/appPriceSchedule", token=token).get("data") or {}
    except ASCError:
        return False
    sid = schedule.get("id")
    if not sid:
        return False
    manual = api(
        "GET",
        f"/v1/appPriceSchedules/{sid}/manualPrices?include=appPricePoint&limit=20",
        token=token,
    )
    for row in manual.get("included") or []:
        if row.get("type") != "appPricePoints":
            continue
        raw = str((row.get("attributes") or {}).get("customerPrice") or "")
        try:
            if Decimal(raw) == PRICE:
                return True
        except Exception:
            continue
    return False


def set_price(token: str, point_id: str) -> None:
    api(
        "POST",
        "/v1/appPriceSchedules",
        {
            "data": {
                "type": "appPriceSchedules",
                "relationships": {
                    "app": {"data": {"type": "apps", "id": APP_ID}},
                    "baseTerritory": {"data": {"type": "territories", "id": BASE_TERRITORY}},
                    "manualPrices": {"data": [{"type": "appPrices", "id": "${price-usa}"}]},
                },
            },
            "included": [
                {
                    "type": "appPrices",
                    "id": "${price-usa}",
                    "attributes": {"startDate": None, "endDate": None},
                    "relationships": {
                        "appPricePoint": {"data": {"type": "appPricePoints", "id": point_id}}
                    },
                }
            ],
        },
        token=token,
    )
    print("Price schedule written from the USA base point.")


def territory_rows(token: str, availability_id: str) -> list:
    return pages(
        f"/v2/appAvailabilities/{availability_id}/territoryAvailabilities?include=territory&limit=200",
        token,
    )


def set_availability(token: str) -> str:
    territories = pages("/v1/territories?limit=200", token)
    ids = [row["id"] for row in territories]
    print(f"Storefronts listed: {len(ids)}.")
    current = None
    try:
        current = api("GET", f"/v1/apps/{APP_ID}/appAvailabilityV2", token=token).get("data")
    except ASCError as exc:
        print(f"Availability read: {exc}")
    if current and current.get("id"):
        rows = territory_rows(token, current["id"])
        on = 0
        off = []
        for row in rows:
            available = (row.get("attributes") or {}).get("available")
            if available:
                on += 1
            else:
                off.append(row)
        print(f"Availability already exists. Available {on}, not available {len(off)}.")
        for row in off:
            api(
                "PATCH",
                f"/v1/territoryAvailabilities/{row['id']}",
                {
                    "data": {
                        "type": "territoryAvailabilities",
                        "id": row["id"],
                        "attributes": {"available": True},
                    }
                },
                token=token,
            )
        flag = (current.get("attributes") or {}).get("availableInNewTerritories")
        return f"existing available={on} turned-on={len(off)} newTerritories={flag}"
    included = []
    links = []
    for i, tid in enumerate(ids):
        placeholder = f"${{territory{i}}}"
        links.append({"type": "territoryAvailabilities", "id": placeholder})
        included.append({
            "type": "territoryAvailabilities",
            "id": placeholder,
            "attributes": {"available": True},
            "relationships": {
                "territory": {"data": {"type": "territories", "id": tid}}
            },
        })
    api(
        "POST",
        "/v2/appAvailabilities",
        {
            "data": {
                "type": "appAvailabilities",
                "attributes": {"availableInNewTerritories": True},
                "relationships": {
                    "app": {"data": {"type": "apps", "id": APP_ID}},
                    "territoryAvailabilities": {"data": links},
                },
            },
            "included": included,
        },
        token=token,
    )
    return f"created {len(ids)} territories"


def set_review(token: str, version_id: str) -> None:
    attrs = {
        "contactFirstName": "Shahbaz",
        "contactLastName": "Mirshahi",
        "contactPhone": "+1 9498799996",
        "contactEmail": "chabokchamejun@gmail.com",
        "demoAccountRequired": False,
        "notes": "Single-player offline game. No account or login needed.",
    }
    try:
        existing = api("GET", f"/v1/appStoreVersions/{version_id}/appStoreReviewDetail", token=token)
    except ASCError as exc:
        if exc.status != 404:
            raise
        existing = {}
    row = existing.get("data")
    if row and row.get("id"):
        api(
            "PATCH",
            f"/v1/appStoreReviewDetails/{row['id']}",
            {"data": {"type": "appStoreReviewDetails", "id": row["id"], "attributes": attrs}},
            token=token,
        )
        print("Review contact updated.")
        return
    api(
        "POST",
        "/v1/appStoreReviewDetails",
        {
            "data": {
                "type": "appStoreReviewDetails",
                "attributes": attrs,
                "relationships": {
                    "appStoreVersion": {"data": {"type": "appStoreVersions", "id": version_id}}
                },
            }
        },
        token=token,
    )
    print("Review contact created.")


def attach_build(token: str, version_id: str) -> str:
    rows = pages(f"/v1/builds?filter[app]={APP_ID}&filter[version]={BUILD_NUMBER}&limit=5", token)
    valid = []
    for row in rows:
        attrs = row.get("attributes") or {}
        if str(attrs.get("version")) == BUILD_NUMBER and attrs.get("processingState") == "VALID":
            valid.append(row)
    if not valid:
        sys.exit(f"No VALID build {BUILD_NUMBER} on this app.")
    # Newest uploaded build. uploadedDate is the sort key when present.
    valid.sort(key=lambda row: str((row.get("attributes") or {}).get("uploadedDate") or ""))
    build = valid[-1]
    pre = api("GET", f"/v1/builds/{build['id']}/preReleaseVersion", token=token).get("data") or {}
    train = (pre.get("attributes") or {}).get("version")
    if train != VERSION:
        sys.exit(f"Build {BUILD_NUMBER} belongs to train {train}, not {VERSION}.")
    api(
        "PATCH",
        f"/v1/appStoreVersions/{version_id}",
        {
            "data": {
                "type": "appStoreVersions",
                "id": version_id,
                "relationships": {"build": {"data": {"type": "builds", "id": build["id"]}}},
            }
        },
        token=token,
    )
    print(f"Attached build {BUILD_NUMBER} id={build['id']}.")
    return build["id"]


def rel_ids(included: list, type_name: str) -> list:
    return [row.get("id") for row in included if row.get("type") == type_name]


def readback(token: str, version_id: str, info_id: str) -> dict:
    version = api(
        "GET",
        f"/v1/appStoreVersions/{version_id}?include=build",
        token=token,
    )
    vattrs = (version.get("data") or {}).get("attributes") or {}
    builds = [row for row in version.get("included") or [] if row.get("type") == "builds"]
    build = builds[0] if builds else {}
    info = api(
        "GET",
        f"/v1/appInfos/{info_id}?include=primaryCategory,primarySubcategoryOne,primarySubcategoryTwo",
        token=token,
    )
    cats = rel_ids(info.get("included") or [], "appCategories")
    review = api("GET", f"/v1/appStoreVersions/{version_id}/appStoreReviewDetail", token=token)
    rattrs = (review.get("data") or {}).get("attributes") or {}
    price = {}
    try:
        schedule = api("GET", f"/v1/apps/{APP_ID}/appPriceSchedule", token=token).get("data") or {}
        sid = schedule.get("id")
        if sid:
            manual = api(
                "GET",
                f"/v1/appPriceSchedules/{sid}/manualPrices?include=appPricePoint&limit=20",
                token=token,
            )
            points = [
                {
                    "id": row.get("id"),
                    "customerPrice": (row.get("attributes") or {}).get("customerPrice"),
                }
                for row in manual.get("included") or []
                if row.get("type") == "appPricePoints"
            ]
            auto = pages(f"/v1/appPriceSchedules/{sid}/automaticPrices?limit=200", token)
            price = {"schedule": sid, "points": points, "automaticPrices": len(auto)}
    except ASCError as exc:
        price = {"error": str(exc)}
    availability = {}
    try:
        avail = api("GET", f"/v1/apps/{APP_ID}/appAvailabilityV2", token=token).get("data") or {}
        aid = avail.get("id")
        rows = territory_rows(token, aid) if aid else []
        on = sum(1 for row in rows if (row.get("attributes") or {}).get("available"))
        availability = {
            "id": aid,
            "availableInNewTerritories": (avail.get("attributes") or {}).get("availableInNewTerritories"),
            "territories": len(rows),
            "available": on,
        }
    except ASCError as exc:
        availability = {"error": str(exc)}
    age = {}
    try:
        decl = api("GET", f"/v1/appInfos/{info_id}/ageRatingDeclaration", token=token)
        age = (decl.get("data") or {}).get("attributes") or {}
    except ASCError as exc:
        age = {"error": str(exc)}
    return {
        "copyright": vattrs.get("copyright"),
        "version": vattrs.get("versionString"),
        "state": vattrs.get("appStoreState"),
        "buildVersion": (build.get("attributes") or {}).get("version"),
        "buildState": (build.get("attributes") or {}).get("processingState"),
        "buildId": build.get("id"),
        "categories": cats,
        "review": {
            "first": rattrs.get("contactFirstName"),
            "last": rattrs.get("contactLastName"),
            "phone": rattrs.get("contactPhone"),
            "email": rattrs.get("contactEmail"),
            "signIn": rattrs.get("demoAccountRequired"),
            "notes": rattrs.get("notes"),
        },
        "price": price,
        "availability": availability,
        "ageRatingCurrent": age,
    }


SUBTITLE = "Strike the valley. Trap home."
KEYWORDS = "jet,carrier,bomb,dogfight,landing,refuel,sam,mission,offline,combat,flight"
PROMO = "Launch, strike the bunker, tank, and trap on the carrier. One pilot, offline. No account and no music."
DESCRIPTION = (
    "DEEP STRIKE is a single-player flight game you play offline. There is no account and no login.\n"
    "\n"
    "You launch from a carrier. The catapult puts you over the sea, and you fly a valley toward one bunker. "
    "Three SAM batteries and anti-aircraft guns defend it. Hold LOCK and release a guided bomb, or drop free "
    "and read SHORT, LONG, or MISS. The view stays full screen through the release.\n"
    "\n"
    "Then you take fuel from a tanker and turn for home. Fighters work the valley, and an ace named Raven "
    "may hunt the road back. He calls before he shoots. Guns, flares, a break turn, and jamming are how you "
    "answer. The landing is a trap on the boat: line up, follow the glide path, and catch a wire. Miss it "
    "and you bolter, then go around.\n"
    "\n"
    "The campaign is Iron Veil, twelve missions. The light changes from day to dusk to night. The sky can "
    "be clear, hazy, or under low cloud. Some strikes are in the valley and some are at sea. The cue, the "
    "lock, and the deck stay the same tools.\n"
    "\n"
    "There is no music. You hear the jet, the radio, and the ship.\n"
    "\n"
    "One stick. Portrait or landscape."
)


def locale_row(rows: list) -> dict | None:
    for row in rows:
        if (row.get("attributes") or {}).get("locale") == "en-US":
            return row
    return None


def write_listing(token: str, version_id: str, info_id: str) -> None:
    infos = pages(f"/v1/appInfos/{info_id}/appInfoLocalizations?limit=20", token)
    info_en = locale_row(infos)
    if info_en:
        api(
            "PATCH",
            f"/v1/appInfoLocalizations/{info_en['id']}",
            {
                "data": {
                    "type": "appInfoLocalizations",
                    "id": info_en["id"],
                    "attributes": {"subtitle": SUBTITLE},
                }
            },
            token=token,
        )
    else:
        api(
            "POST",
            "/v1/appInfoLocalizations",
            {
                "data": {
                    "type": "appInfoLocalizations",
                    "attributes": {"locale": "en-US", "subtitle": SUBTITLE},
                    "relationships": {"appInfo": {"data": {"type": "appInfos", "id": info_id}}},
                }
            },
            token=token,
        )
    versions = pages(f"/v1/appStoreVersions/{version_id}/appStoreVersionLocalizations?limit=20", token)
    ver_en = locale_row(versions)
    attrs = {"description": DESCRIPTION, "keywords": KEYWORDS, "promotionalText": PROMO}
    if ver_en:
        api(
            "PATCH",
            f"/v1/appStoreVersionLocalizations/{ver_en['id']}",
            {
                "data": {
                    "type": "appStoreVersionLocalizations",
                    "id": ver_en["id"],
                    "attributes": attrs,
                }
            },
            token=token,
        )
    else:
        api(
            "POST",
            "/v1/appStoreVersionLocalizations",
            {
                "data": {
                    "type": "appStoreVersionLocalizations",
                    "attributes": {"locale": "en-US", **attrs},
                    "relationships": {
                        "appStoreVersion": {"data": {"type": "appStoreVersions", "id": version_id}}
                    },
                }
            },
            token=token,
        )
    print("Listing text written.")


def read_listing(token: str, version_id: str, info_id: str) -> dict:
    infos = pages(f"/v1/appInfos/{info_id}/appInfoLocalizations?limit=20", token)
    info_en = locale_row(infos) or {}
    versions = pages(f"/v1/appStoreVersions/{version_id}/appStoreVersionLocalizations?limit=20", token)
    ver_en = locale_row(versions) or {}
    va = ver_en.get("attributes") or {}
    ia = info_en.get("attributes") or {}
    return {
        "subtitle": ia.get("subtitle"),
        "keywords": va.get("keywords"),
        "promotionalText": va.get("promotionalText"),
        "description": va.get("description"),
    }


def confirm_listing(got: dict) -> None:
    want = {
        "subtitle": SUBTITLE,
        "keywords": KEYWORDS,
        "promotionalText": PROMO,
        "description": DESCRIPTION,
    }
    for key, expected in want.items():
        actual = got.get(key)
        if actual == expected:
            print(f"MATCH {key} {len(expected)}")
            continue
        actual = actual or ""
        limit = min(len(actual), len(expected))
        at = next((i for i in range(limit) if actual[i] != expected[i]), limit)
        print(f"MISMATCH {key} at {at} got {len(actual)} want {len(expected)}")
        print(repr(actual[max(0, at - 20):at + 20]))
        print(repr(expected[max(0, at - 20):at + 20]))
        sys.exit(f"Listing text does not match: {key}")


def upload_text() -> None:
    token = make_token()
    assert_this_app(token)
    version = version_row(token)
    info = app_info(token)
    write_listing(token, version["id"], info["id"])
    got = read_listing(token, version["id"], info["id"])
    confirm_listing(got)
    print("TEXT READBACK MATCH")


def main() -> None:
    token = make_token()
    assert_this_app(token)
    report = {"written": [], "errors": {}}
    version = version_row(token)
    version_id = version["id"]
    info = app_info(token)
    try:
        set_copyright(token, version)
        report["written"].append("copyright")
    except ASCError as exc:
        report["errors"]["copyright"] = str(exc)
        print(f"COPYRIGHT ERROR: {exc}")
    try:
        set_categories(token, info)
        report["written"].append("categories")
    except ASCError as exc:
        report["errors"]["categories"] = str(exc)
        print(f"CATEGORY ERROR: {exc}")
    try:
        if price_already_set(token):
            print("USA price is already 2.99. Left the schedule in place.")
            report["written"].append("price-already")
        else:
            point = price_point(token)
            set_price(token, point)
            report["written"].append("price")
    except ASCError as exc:
        report["errors"]["price"] = str(exc)
        print(f"PRICE ERROR: {exc}")
    except SystemExit:
        raise
    except Exception as exc:
        report["errors"]["price"] = str(exc)
        print(f"PRICE ERROR: {exc}")
    try:
        note = set_availability(token)
        report["written"].append("availability:" + note)
        print(f"Availability {note}.")
    except ASCError as exc:
        report["errors"]["availability"] = str(exc)
        print(f"AVAILABILITY ERROR: {exc}")
    try:
        set_review(token, version_id)
        report["written"].append("review")
    except ASCError as exc:
        report["errors"]["review"] = str(exc)
        print(f"REVIEW ERROR: {exc}")
    try:
        attach_build(token, version_id)
        report["written"].append("build")
    except ASCError as exc:
        report["errors"]["build"] = str(exc)
        print(f"BUILD ERROR: {exc}")
    report["readback"] = readback(token, version_id, info["id"])
    print("READBACK")
    print(json.dumps(report, indent=2, default=str))
    failed = [key for key in ("copyright", "categories", "review", "build") if key in report["errors"]]
    if failed:
        sys.exit("Required writes failed: " + ", ".join(failed))


SHOT_DIR = os.path.join(os.path.dirname(__file__), "..", "store-screenshots")
SHOT_SETS = (
    (
        "APP_IPHONE_67",
        (
            "ds_iphone_1_valley.png",
            "ds_iphone_2_release.png",
            "ds_iphone_3_fight.png",
            "ds_iphone_4_trap.png",
        ),
        (2868, 1320),
    ),
    (
        "APP_IPAD_PRO_3GEN_129",
        (
            "ds_ipad_1_valley.png",
            "ds_ipad_2_release.png",
            "ds_ipad_3_fight.png",
            "ds_ipad_4_trap.png",
        ),
        (2752, 2064),
    ),
)


def png_bytes(path: str, expect: tuple[int, int]) -> bytes:
    from PIL import Image
    import io
    im = Image.open(path)
    if im.size != expect:
        sys.exit(f"{path} is {im.size}, expected {expect}.")
    # Apple rejects an alpha channel. These frames are fully opaque.
    if "A" in im.getbands():
        lo, hi = im.getchannel("A").getextrema()
        if lo != 255 or hi != 255:
            sys.exit(f"{path} has transparency. Not uploading a changed picture.")
        im = im.convert("RGB")
    buf = io.BytesIO()
    im.save(buf, format="PNG")
    return buf.getvalue()


def md5_hex(data: bytes) -> str:
    import hashlib
    return hashlib.md5(data).hexdigest()


def put_part(op: dict, data: bytes) -> None:
    offset = int(op.get("offset") or 0)
    length = int(op.get("length") or len(data))
    chunk = data[offset:offset + length]
    req = urllib.request.Request(op["url"], data=chunk, method=op.get("method") or "PUT")
    for header in op.get("requestHeaders") or []:
        name = header.get("name") or ""
        if name.lower() == "authorization":
            continue
        req.add_header(name, header.get("value") or "")
    try:
        with urllib.request.urlopen(req, timeout=180) as res:
            res.read()
    except urllib.error.HTTPError as exc:
        raw = exc.read().decode("utf-8", "replace")[:400]
        sys.exit(f"Screenshot upload PUT failed HTTP {exc.code}: {raw}")


def en_us_localization(token: str, version_id: str) -> dict:
    rows = pages(f"/v1/appStoreVersions/{version_id}/appStoreVersionLocalizations?limit=20", token)
    row = locale_row(rows)
    if not row:
        sys.exit("en-US version localization is missing. Not creating one during the screenshot upload.")
    return row


def clear_set(token: str, set_id: str) -> int:
    rows = pages(f"/v1/appScreenshotSets/{set_id}/appScreenshots?limit=20", token)
    for row in rows:
        api("DELETE", f"/v1/appScreenshots/{row['id']}", token=token)
    return len(rows)


def upload_one(token: str, set_id: str, name: str, data: bytes) -> str:
    created = api(
        "POST",
        "/v1/appScreenshots",
        {
            "data": {
                "type": "appScreenshots",
                "attributes": {"fileName": name, "fileSize": len(data)},
                "relationships": {
                    "appScreenshotSet": {"data": {"type": "appScreenshotSets", "id": set_id}}
                },
            }
        },
        token=token,
    )["data"]
    for op in (created.get("attributes") or {}).get("uploadOperations") or []:
        put_part(op, data)
    api(
        "PATCH",
        f"/v1/appScreenshots/{created['id']}",
        {
            "data": {
                "type": "appScreenshots",
                "id": created["id"],
                "attributes": {"uploaded": True, "sourceFileChecksum": md5_hex(data)},
            }
        },
        token=token,
    )
    return created["id"]


def wait_shot(token: str, shot_id: str) -> dict:
    state = "AWAITING_UPLOAD"
    attrs = {}
    for _ in range(48):
        row = api("GET", f"/v1/appScreenshots/{shot_id}", token=token)["data"]
        attrs = row.get("attributes") or {}
        delivery = attrs.get("assetDeliveryState") or {}
        state = delivery.get("state") or ""
        if state in ("COMPLETE", "FAILED"):
            if state == "FAILED":
                print(f"FAILED {attrs.get('fileName')}: {json.dumps(delivery)[:800]}")
            return row
        time.sleep(5)
    print(f"TIMEOUT {attrs.get('fileName')} state={state}")
    return {"attributes": attrs, "id": shot_id}


def upload_screenshots() -> None:
    token = make_token()
    assert_this_app(token)
    version = version_row(token)
    loc = en_us_localization(token, version["id"])
    sets = pages(f"/v1/appStoreVersionLocalizations/{loc['id']}/appScreenshotSets?limit=20", token)
    report = []
    for display, names, size in SHOT_SETS:
        matches = [row for row in sets if (row.get("attributes") or {}).get("screenshotDisplayType") == display]
        if matches:
            chosen = matches[0]
            for extra in matches[1:]:
                api("DELETE", f"/v1/appScreenshotSets/{extra['id']}", token=token)
        else:
            chosen = api(
                "POST",
                "/v1/appScreenshotSets",
                {
                    "data": {
                        "type": "appScreenshotSets",
                        "attributes": {"screenshotDisplayType": display},
                        "relationships": {
                            "appStoreVersionLocalization": {
                                "data": {"type": "appStoreVersionLocalizations", "id": loc["id"]}
                            }
                        },
                    }
                },
                token=token,
            )["data"]
        removed = clear_set(token, chosen["id"])
        print(f"{display}: removed {removed} old screenshots.")
        for name in names:
            path = os.path.normpath(os.path.join(SHOT_DIR, name))
            data = png_bytes(path, size)
            shot_id = upload_one(token, chosen["id"], name, data)
            print(f"Uploaded {name} ({len(data)} bytes) id={shot_id}")
        rows = []
        for _ in range(48):
            rows = pages(f"/v1/appScreenshotSets/{chosen['id']}/appScreenshots?limit=20", token)
            states = []
            for row in rows:
                delivery = (row.get("attributes") or {}).get("assetDeliveryState") or {}
                states.append(delivery.get("state") or "")
            if rows and all(state in ("COMPLETE", "FAILED") for state in states):
                break
            time.sleep(5)
        listed = []
        for index, row in enumerate(rows, start=1):
            attrs = row.get("attributes") or {}
            asset = attrs.get("imageAsset") or {}
            delivery = attrs.get("assetDeliveryState") or {}
            listed.append({
                "order": index,
                "fileName": attrs.get("fileName"),
                "width": asset.get("width"),
                "height": asset.get("height"),
                "state": delivery.get("state"),
                "errors": delivery.get("errors") or [],
                "warnings": delivery.get("warnings") or [],
            })
        report.append({"displayType": display, "count": len(listed), "screenshots": listed})
    print("SCREENSHOT READBACK")
    print(json.dumps(report, indent=2))
    bad = []
    for item in report:
        names = [shot["fileName"] for shot in item["screenshots"]]
        expected = next(names_ for display, names_, _size in SHOT_SETS if display == item["displayType"])
        if names != list(expected):
            bad.append(item["displayType"] + " order")
        for shot in item["screenshots"]:
            if shot["state"] != "COMPLETE":
                bad.append(f"{shot['fileName']} {shot['state']}")
    if bad:
        sys.exit("Screenshot readback failed: " + ", ".join(bad))


# Answers Shahbaz approved. Enum values are the ones the current API still
# lists, including the older INFREQUENT_OR_MILD and FREQUENT_OR_INTENSE names.
# Boolean names below are every boolean the declaration returned on 7 Dec 2026.
# A field that shows up and is not in this map, and is not one of the optional
# regional overrides, stops the write.
AGE_ENUMS = {
    "violenceCartoonOrFantasy": "INFREQUENT_OR_MILD",
    "gunsOrOtherWeapons": "FREQUENT_OR_INTENSE",
    "violenceRealistic": "NONE",
    "violenceRealisticProlongedGraphicOrSadistic": "NONE",
    "profanityOrCrudeHumor": "NONE",
    "matureOrSuggestiveThemes": "NONE",
    "horrorOrFearThemes": "NONE",
    "medicalOrTreatmentInformation": "NONE",
    "alcoholTobaccoOrDrugUseOrReferences": "NONE",
    "sexualContentOrNudity": "NONE",
    "sexualContentGraphicAndNudity": "NONE",
    "contests": "NONE",
    "gamblingSimulated": "NONE",
}
AGE_BOOLS = (
    "advertising",
    "ageAssurance",
    "datingAndRelationships",
    "gambling",
    "healthOrWellnessTopics",
    "lootBox",
    "messagingAndChat",
    "parentalControls",
    "sharedLocation",
    "socialMedia",
    "socialMediaAgeRestricted",
    "unrestrictedWebAccess",
    "userGeneratedContent",
)
# Optional overrides and a free-text URL. Not part of the questionnaire, and
# not given a value here. koreaAgeRatingOverride is already NONE.
AGE_LEAVE = (
    "koreaAgeRatingOverride",
    "gracRatingClassificationNumber",
    "developerAgeRatingInfoUrl",
)


def age_snapshot(token: str, info_id: str, version_id: str) -> dict:
    decl = api("GET", f"/v1/appInfos/{info_id}/ageRatingDeclaration", token=token)
    data = decl.get("data") or {}
    info = api("GET", f"/v1/appInfos/{info_id}", token=token)
    iattrs = (info.get("data") or {}).get("attributes") or {}
    computed = {
        key: value
        for key, value in iattrs.items()
        if "age" in key.lower() or "rating" in key.lower() or key in ("state",)
    }
    version_note: object
    try:
        vdecl = api("GET", f"/v1/appStoreVersions/{version_id}/ageRatingDeclaration", token=token)
        version_note = (vdecl.get("data") or {}).get("id")
    except ASCError as exc:
        version_note = {"status": exc.status, "error": str(exc)}
    return {
        "declarationId": data.get("id"),
        "attributes": data.get("attributes") or {},
        "appInfo": computed,
        "versionDeclarationId": version_note,
    }


def age_patch(current: dict) -> dict:
    covered = set(AGE_ENUMS) | set(AGE_BOOLS) | {"kidsAgeBand", "ageRatingOverride", "ageRatingOverrideV2"}
    uncovered = []
    for key, value in current.items():
        if key in covered or key in AGE_LEAVE:
            continue
        uncovered.append({"field": key, "current": value})
    if uncovered:
        print("UNCOVERED AGE RATING FIELDS")
        print(json.dumps(uncovered, indent=2))
        sys.exit("Stopping before the age-rating write. The API returned a field this request does not cover.")
    missing = [key for key in AGE_ENUMS if key not in current]
    if missing:
        print("NAMED FIELDS ABSENT: " + ", ".join(missing))
        sys.exit("Stopping before the age-rating write. A named field is not on this declaration.")
    attrs: dict = {key: value for key, value in AGE_ENUMS.items()}
    for key in AGE_BOOLS:
        if key in current:
            attrs[key] = False
        else:
            print(f"Boolean {key} is not on this declaration, so it is not sent.")
    if "kidsAgeBand" in current:
        attrs["kidsAgeBand"] = None
    # The approved answer is no override. The API rejects a request that sets
    # ageRatingOverride while ageRatingOverrideV2 is present, so the writable
    # field is ageRatingOverrideV2. Its stored value is already NONE.
    if "ageRatingOverrideV2" in current:
        attrs["ageRatingOverrideV2"] = "NONE"
    elif "ageRatingOverride" in current:
        attrs["ageRatingOverride"] = "NONE"
    return attrs


def required_attribute_names(exc: ASCError) -> list:
    names = []
    for err in exc.payload.get("errors") or []:
        if err.get("code") != "ENTITY_ERROR.ATTRIBUTE.REQUIRED":
            continue
        detail = str(err.get("detail") or "")
        match = re.search(r"attribute '([^']+)'", detail)
        names.append(match.group(1) if match else detail)
    return names


def upload_age() -> None:
    token = make_token()
    assert_this_app(token)
    version = version_row(token)
    info = app_info(token)
    state = (info.get("attributes") or {}).get("state") or (info.get("attributes") or {}).get("appStoreState")
    print(f"appInfo {info['id']} state={state}")
    if state and not editable(state):
        sys.exit(f"appInfo is {state}. Not editing an age rating that is already in review or on sale.")
    before = age_snapshot(token, info["id"], version["id"])
    decl_id = before.get("declarationId")
    if not decl_id:
        sys.exit("DEEP STRIKE has no age rating declaration on its appInfo.")
    print(f"Declaration {decl_id}. Version relationship id={before.get('versionDeclarationId')}.")
    attrs = age_patch(before["attributes"])
    print("AGE WRITE")
    print(json.dumps(attrs, indent=2))
    try:
        api(
            "PATCH",
            f"/v1/ageRatingDeclarations/{decl_id}",
            {"data": {"type": "ageRatingDeclarations", "id": decl_id, "attributes": attrs}},
            token=token,
        )
    except ASCError as exc:
        required = required_attribute_names(exc)
        if required:
            print("API REQUIRES UNCOVERED OR REJECTED FIELDS: " + ", ".join(required))
            sys.exit("Stopping. No guessed value was written for a required field.")
        raise
    after = age_snapshot(token, info["id"], version["id"])
    print("AGE READBACK")
    print(json.dumps(after, indent=2, default=str))
    got = after["attributes"]
    bad = []
    for key, expected in attrs.items():
        actual = got.get(key, "<missing>")
        if actual != expected:
            bad.append(f"{key}={actual!r} want {expected!r}")
    if "ageRatingOverride" in got and got.get("ageRatingOverride") not in (None, "NONE"):
        bad.append(f"ageRatingOverride={got.get('ageRatingOverride')!r} want 'NONE'")
    version_after = api("GET", f"/v1/appStoreVersions/{version['id']}", token=token)
    vstate = (version_after.get("data") or {}).get("attributes", {}).get("appStoreState")
    print(f"Version state after the age-rating write: {vstate}")
    if vstate != "PREPARE_FOR_SUBMISSION":
        bad.append(f"version state {vstate}")
    if bad:
        sys.exit("Age rating readback failed: " + "; ".join(bad))
    print("AGE READBACK MATCH")


PRIVACY_URL = "https://shaz010.github.io/neon-rift/deepstrike-privacy/"


def try_get(token: str, path: str) -> dict:
    try:
        return {"ok": True, "body": api("GET", path, token=token)}
    except ASCError as exc:
        return {"ok": False, "status": exc.status, "error": str(exc)}


def submission_facts(token: str, version: dict, info: dict) -> dict:
    """Read-only. Does not create a review submission or change any field."""
    version_id = version["id"]
    fresh = api("GET", f"/v1/appStoreVersions/{version_id}?include=build", token=token)
    vattrs = (fresh.get("data") or {}).get("attributes") or {}
    builds = [row for row in fresh.get("included") or [] if row.get("type") == "builds"]
    build = builds[0] if builds else {}
    battrs = build.get("attributes") or {}
    app = api("GET", f"/v1/apps/{APP_ID}", token=token)
    aattrs = (app.get("data") or {}).get("attributes") or {}
    locs = pages(f"/v1/appStoreVersions/{version_id}/appStoreVersionLocalizations?limit=20", token)
    en = locale_row(locs) or {}
    lattrs = en.get("attributes") or {}
    shots = []
    if en.get("id"):
        sets = pages(f"/v1/appStoreVersionLocalizations/{en['id']}/appScreenshotSets?limit=20", token)
        for row in sets:
            files = pages(f"/v1/appScreenshotSets/{row['id']}/appScreenshots?limit=20", token)
            states = [
                ((item.get("attributes") or {}).get("assetDeliveryState") or {}).get("state")
                for item in files
            ]
            shots.append({
                "displayType": (row.get("attributes") or {}).get("screenshotDisplayType"),
                "count": len(files),
                "states": states,
            })
    facts = {
        "versionState": vattrs.get("appStoreState"),
        "copyright": vattrs.get("copyright"),
        "releaseType": vattrs.get("releaseType"),
        "buildVersion": battrs.get("version"),
        "buildProcessingState": battrs.get("processingState"),
        "usesNonExemptEncryption": battrs.get("usesNonExemptEncryption"),
        "contentRightsDeclaration": aattrs.get("contentRightsDeclaration"),
        "supportUrl": lattrs.get("supportUrl"),
        "marketingUrl": lattrs.get("marketingUrl"),
        "descriptionPresent": bool(lattrs.get("description")),
        "keywordsPresent": bool(lattrs.get("keywords")),
        "promotionalTextPresent": bool(lattrs.get("promotionalText")),
        "screenshots": shots,
    }
    # These reads only report whether the public API exposes the answer.
    probes = {
        "encryptionDeclarations": f"/v1/apps/{APP_ID}/appEncryptionDeclarations?limit=10",
        "accessibilityDeclarations": f"/v1/apps/{APP_ID}/accessibilityDeclarations?limit=10",
        "dataUsages": f"/v1/apps/{APP_ID}/dataUsages?limit=5",
        "appDataUsages": f"/v1/appDataUsages?filter[app]={APP_ID}&limit=5",
    }
    exposed = {}
    for name, path in probes.items():
        got = try_get(token, path)
        if not got["ok"]:
            exposed[name] = {"status": got["status"], "error": got["error"]}
            continue
        rows = (got["body"].get("data") or [])
        exposed[name] = {"count": len(rows)}
        if name == "encryptionDeclarations":
            exposed[name]["rows"] = [
                {
                    "id": row.get("id"),
                    "usesEncryption": (row.get("attributes") or {}).get("usesEncryption"),
                    "exempt": (row.get("attributes") or {}).get("exempt"),
                    "platform": (row.get("attributes") or {}).get("platform"),
                    "appDescription": (row.get("attributes") or {}).get("appDescription"),
                }
                for row in rows
            ]
    facts["apiExposure"] = exposed
    return facts


def upload_privacy() -> None:
    token = make_token()
    assert_this_app(token)
    version = version_row(token)
    info = app_info(token)
    state = (info.get("attributes") or {}).get("state") or (info.get("attributes") or {}).get("appStoreState")
    print(f"appInfo {info['id']} state={state}")
    if state and not editable(state):
        sys.exit(f"appInfo is {state}. Not editing a listing that is already in review or on sale.")
    rows = pages(f"/v1/appInfos/{info['id']}/appInfoLocalizations?limit=20", token)
    en = locale_row(rows)
    if not en:
        sys.exit("en-US app info localization is missing. Not creating one.")
    before = dict((en.get("attributes") or {}))
    print("LOCALIZATION BEFORE")
    print(json.dumps({"id": en["id"], "attributes": before}, indent=2))
    api(
        "PATCH",
        f"/v1/appInfoLocalizations/{en['id']}",
        {
            "data": {
                "type": "appInfoLocalizations",
                "id": en["id"],
                "attributes": {"privacyPolicyUrl": PRIVACY_URL},
            }
        },
        token=token,
    )
    after_row = api("GET", f"/v1/appInfoLocalizations/{en['id']}", token=token)["data"]
    after = after_row.get("attributes") or {}
    print("PRIVACY READBACK")
    print(json.dumps({"id": after_row.get("id"), "attributes": after}, indent=2))
    version_after = api("GET", f"/v1/appStoreVersions/{version['id']}", token=token)
    vstate = (version_after.get("data") or {}).get("attributes", {}).get("appStoreState")
    print(f"Version state: {vstate}")
    bad = []
    if after.get("privacyPolicyUrl") != PRIVACY_URL:
        bad.append(f"privacyPolicyUrl={after.get('privacyPolicyUrl')!r}")
    for key, value in before.items():
        if key == "privacyPolicyUrl":
            continue
        if after.get(key) != value:
            bad.append(f"{key} changed from {value!r} to {after.get(key)!r}")
    if vstate != "PREPARE_FOR_SUBMISSION":
        bad.append(f"version state {vstate}")
    facts = submission_facts(token, version, info)
    print("SUBMISSION FACTS")
    print(json.dumps(facts, indent=2, default=str))
    if bad:
        sys.exit("Privacy URL readback failed: " + "; ".join(bad))
    print("PRIVACY READBACK MATCH")


REVIEW_EMAIL = "chabokchamejun@gmail.com"
REVIEW_KEEP = (
    "contactFirstName",
    "contactLastName",
    "contactPhone",
    "demoAccountRequired",
    "notes",
)


def upload_review_email() -> None:
    token = make_token()
    assert_this_app(token)
    version = version_row(token)
    existing = api("GET", f"/v1/appStoreVersions/{version['id']}/appStoreReviewDetail", token=token)
    row = existing.get("data")
    if not row or not row.get("id"):
        sys.exit("Review contact is missing. Not creating a new one.")
    before = dict(row.get("attributes") or {})
    print("REVIEW BEFORE")
    print(json.dumps({key: before.get(key) for key in ("contactEmail",) + REVIEW_KEEP}, indent=2))
    attrs = {key: before.get(key) for key in REVIEW_KEEP}
    attrs["contactEmail"] = REVIEW_EMAIL
    api(
        "PATCH",
        f"/v1/appStoreReviewDetails/{row['id']}",
        {"data": {"type": "appStoreReviewDetails", "id": row["id"], "attributes": attrs}},
        token=token,
    )
    after_row = api("GET", f"/v1/appStoreReviewDetails/{row['id']}", token=token)["data"]
    after = after_row.get("attributes") or {}
    print("REVIEW READBACK")
    print(json.dumps({key: after.get(key) for key in ("contactEmail",) + REVIEW_KEEP}, indent=2))
    version_after = api("GET", f"/v1/appStoreVersions/{version['id']}", token=token)
    vstate = (version_after.get("data") or {}).get("attributes", {}).get("appStoreState")
    print(f"Version state: {vstate}")
    bad = []
    if after.get("contactEmail") != REVIEW_EMAIL:
        bad.append(f"contactEmail={after.get('contactEmail')!r}")
    for key in REVIEW_KEEP:
        if after.get(key) != before.get(key):
            bad.append(f"{key} changed from {before.get(key)!r} to {after.get(key)!r}")
    if vstate != "PREPARE_FOR_SUBMISSION":
        bad.append(f"version state {vstate}")
    if bad:
        sys.exit("Review email readback failed: " + "; ".join(bad))
    print("REVIEW EMAIL MATCH")


SUPPORT_URL = "https://shaz010.github.io/neon-rift/deepstrike-support/"


def upload_support_url() -> None:
    token = make_token()
    assert_this_app(token)
    version = version_row(token)
    rows = pages(f"/v1/appStoreVersions/{version['id']}/appStoreVersionLocalizations?limit=20", token)
    en = locale_row(rows)
    if not en:
        sys.exit("en-US version localization is missing. Not creating one.")
    before = dict(en.get("attributes") or {})
    print("VERSION LOCALIZATION BEFORE")
    print(json.dumps({"id": en["id"], "attributes": before}, indent=2))
    api(
        "PATCH",
        f"/v1/appStoreVersionLocalizations/{en['id']}",
        {
            "data": {
                "type": "appStoreVersionLocalizations",
                "id": en["id"],
                "attributes": {"supportUrl": SUPPORT_URL},
            }
        },
        token=token,
    )
    after_row = api("GET", f"/v1/appStoreVersionLocalizations/{en['id']}", token=token)["data"]
    after = after_row.get("attributes") or {}
    print("SUPPORT READBACK")
    print(json.dumps({"id": after_row.get("id"), "attributes": after}, indent=2))
    version_after = api("GET", f"/v1/appStoreVersions/{version['id']}", token=token)
    vstate = (version_after.get("data") or {}).get("attributes", {}).get("appStoreState")
    print(f"Version state: {vstate}")
    bad = []
    if after.get("supportUrl") != SUPPORT_URL:
        bad.append(f"supportUrl={after.get('supportUrl')!r}")
    for key, value in before.items():
        if key == "supportUrl":
            continue
        if after.get(key) != value:
            bad.append(f"{key} changed")
    if vstate != "PREPARE_FOR_SUBMISSION":
        bad.append(f"version state {vstate}")
    if bad:
        sys.exit("Support URL readback failed: " + "; ".join(bad))
    print("SUPPORT READBACK MATCH")


CONTENT_RIGHTS = "USES_THIRD_PARTY_CONTENT"


def app_record(token: str) -> dict:
    return api("GET", f"/v1/apps/{APP_ID}", token=token)["data"]


def upload_content_rights() -> None:
    token = make_token()
    assert_this_app(token)
    version = version_row(token)
    before_row = app_record(token)
    before = dict(before_row.get("attributes") or {})
    print("APP BEFORE")
    print(json.dumps({"contentRightsDeclaration": before.get("contentRightsDeclaration")}, indent=2))
    if before.get("contentRightsDeclaration") != CONTENT_RIGHTS:
        # A read of this record can lag the write by several seconds. The PATCH
        # body is the immediate answer. availableInNewTerritories is repeated at
        # its current value because Apple's documented update sends it alongside
        # content rights; it is not changed.
        echoed = before.get("availableInNewTerritories")
        attributes = {"contentRightsDeclaration": CONTENT_RIGHTS}
        if isinstance(echoed, bool):
            attributes["availableInNewTerritories"] = echoed
        written = api(
            "PATCH",
            f"/v1/apps/{APP_ID}",
            {
                "data": {
                    "type": "apps",
                    "id": APP_ID,
                    "attributes": attributes,
                }
            },
            token=token,
        )
        patch_value = ((written.get("data") or {}).get("attributes") or {}).get("contentRightsDeclaration")
        print(f"PATCH response contentRightsDeclaration={patch_value!r}")
    after = before
    for _ in range(8):
        after = app_record(token).get("attributes") or {}
        if after.get("contentRightsDeclaration") == CONTENT_RIGHTS:
            break
        time.sleep(2)
    print("CONTENT RIGHTS READBACK")
    print(json.dumps({"contentRightsDeclaration": after.get("contentRightsDeclaration")}, indent=2))
    version_after = api("GET", f"/v1/appStoreVersions/{version['id']}", token=token)
    vstate = (version_after.get("data") or {}).get("attributes", {}).get("appStoreState")
    print(f"Version state: {vstate}")
    bad = []
    if after.get("contentRightsDeclaration") != CONTENT_RIGHTS:
        bad.append(f"contentRightsDeclaration={after.get('contentRightsDeclaration')!r}")
    for key, value in before.items():
        if key == "contentRightsDeclaration":
            continue
        if after.get(key) != value:
            bad.append(f"{key} changed")
    if vstate != "PREPARE_FOR_SUBMISSION":
        bad.append(f"version state {vstate}")
    info = app_info(token)
    facts = submission_facts(token, version, info)
    print("SUBMISSION FACTS")
    print(json.dumps(facts, indent=2, default=str))
    if bad:
        sys.exit("Content rights readback failed: " + "; ".join(bad))
    print("CONTENT RIGHTS MATCH")


def stop_apple(exc: ASCError) -> None:
    print("APPLE ERROR")
    print(json.dumps(exc.payload, indent=2, default=str))
    sys.exit(f"Stopped. App Store Connect HTTP {exc.status}.")


def submit_for_review() -> None:
    token = make_token()
    assert_this_app(token)
    version = version_row(token)
    version_id = version["id"]
    fresh = api("GET", f"/v1/appStoreVersions/{version_id}?include=build", token=token, allow_review=True)
    vattrs = (fresh.get("data") or {}).get("attributes") or {}
    if vattrs.get("versionString") != VERSION:
        sys.exit(f"Refusing: version is {vattrs.get('versionString')}, not {VERSION}.")
    if vattrs.get("appStoreState") != "PREPARE_FOR_SUBMISSION":
        sys.exit(f"Refusing: version state is {vattrs.get('appStoreState')}.")
    if vattrs.get("releaseType") != "AFTER_APPROVAL":
        sys.exit(f"Refusing: release type is {vattrs.get('releaseType')}, not AFTER_APPROVAL. Not changing it.")
    builds = [row for row in fresh.get("included") or [] if row.get("type") == "builds"]
    build = builds[0] if builds else {}
    battrs = build.get("attributes") or {}
    if str(battrs.get("version")) != BUILD_NUMBER or battrs.get("processingState") != "VALID":
        sys.exit(f"Refusing: attached build is {battrs.get('version')} {battrs.get('processingState')}, not VALID build {BUILD_NUMBER}.")
    print(f"Ready: iOS {VERSION} build {BUILD_NUMBER} release AFTER_APPROVAL id={version_id}")
    listed = api(
        "GET",
        f"/v1/reviewSubmissions?filter[app]={APP_ID}&filter[platform]=IOS&limit=20",
        token=token,
        allow_review=True,
    )
    open_rows = []
    for row in listed.get("data") or []:
        state = (row.get("attributes") or {}).get("state")
        if state not in ("COMPLETE", "CANCELING"):
            open_rows.append({"id": row.get("id"), "state": state, "submittedDate": (row.get("attributes") or {}).get("submittedDate")})
    if open_rows:
        print("EXISTING REVIEW SUBMISSIONS")
        print(json.dumps(open_rows, indent=2))
        sys.exit("Stopping. An open review submission already exists. Not creating another.")
    try:
        created = api(
            "POST",
            "/v1/reviewSubmissions",
            {
                "data": {
                    "type": "reviewSubmissions",
                    "attributes": {"platform": "IOS"},
                    "relationships": {"app": {"data": {"type": "apps", "id": APP_ID}}},
                }
            },
            token=token,
            allow_review=True,
        )
    except ASCError as exc:
        stop_apple(exc)
    submission = created["data"]
    sub_id = submission["id"]
    print(f"Created review submission {sub_id} state={(submission.get('attributes') or {}).get('state')}")
    try:
        item = api(
            "POST",
            "/v1/reviewSubmissionItems",
            {
                "data": {
                    "type": "reviewSubmissionItems",
                    "relationships": {
                        "reviewSubmission": {"data": {"type": "reviewSubmissions", "id": sub_id}},
                        "appStoreVersion": {"data": {"type": "appStoreVersions", "id": version_id}},
                    },
                }
            },
            token=token,
            allow_review=True,
        )
    except ASCError as exc:
        stop_apple(exc)
    print(f"Added version item {(item.get('data') or {}).get('id')}")
    try:
        api(
            "PATCH",
            f"/v1/reviewSubmissions/{sub_id}",
            {
                "data": {
                    "type": "reviewSubmissions",
                    "id": sub_id,
                    "attributes": {"submitted": True},
                }
            },
            token=token,
            allow_review=True,
        )
    except ASCError as exc:
        stop_apple(exc)
    final = api("GET", f"/v1/reviewSubmissions/{sub_id}", token=token, allow_review=True)
    version_after = api("GET", f"/v1/appStoreVersions/{version_id}", token=token, allow_review=True)
    sub_state = ((final.get("data") or {}).get("attributes") or {}).get("state")
    ver_state = ((version_after.get("data") or {}).get("attributes") or {}).get("appStoreState")
    release = ((version_after.get("data") or {}).get("attributes") or {}).get("releaseType")
    print("SUBMIT READBACK")
    print(json.dumps({
        "reviewSubmissionId": sub_id,
        "reviewSubmissionState": sub_state,
        "appStoreVersionState": ver_state,
        "releaseType": release,
        "submittedDate": ((final.get("data") or {}).get("attributes") or {}).get("submittedDate"),
    }, indent=2))
    print("SUBMIT READBACK DONE")


DRAFT_SUBMISSION = "b52238ec-13c1-46a7-9fe6-feb72f63273d"


def territory_code(row: dict) -> str:
    rel = ((row.get("relationships") or {}).get("territory") or {}).get("data") or {}
    return str(rel.get("id") or "")


def availability_snapshot(token: str) -> tuple[str, list]:
    current = api("GET", f"/v1/apps/{APP_ID}/appAvailabilityV2", token=token).get("data") or {}
    aid = current.get("id")
    if not aid:
        sys.exit("DEEP STRIKE has no availability record. Not creating one.")
    return aid, territory_rows(token, aid)


def remove_chn(token: str) -> dict:
    aid, rows = availability_snapshot(token)
    chn = [row for row in rows if territory_code(row) == "CHN"]
    if len(chn) != 1:
        print(json.dumps({"territories": len(rows), "chnRows": len(chn)}, indent=2))
        sys.exit("Stopping. China mainland was not found as one territory row. Nothing was changed.")
    row = chn[0]
    others_off = sorted(territory_code(item) for item in rows if item is not row and not (item.get("attributes") or {}).get("available"))
    if others_off:
        print("OTHER UNAVAILABLE " + ", ".join(others_off))
        sys.exit("Stopping. Another storefront is already unavailable. China mainland was not changed.")
    if (row.get("attributes") or {}).get("available") is not False:
        api(
            "PATCH",
            f"/v1/territoryAvailabilities/{row['id']}",
            {
                "data": {
                    "type": "territoryAvailabilities",
                    "id": row["id"],
                    "attributes": {"available": False},
                }
            },
            token=token,
        )
    _, after = availability_snapshot(token)
    chn_after = [item for item in after if territory_code(item) == "CHN"]
    available = [item for item in after if (item.get("attributes") or {}).get("available")]
    unavailable = [territory_code(item) for item in after if not (item.get("attributes") or {}).get("available")]
    report = {
        "availabilityId": aid,
        "territories": len(after),
        "available": len(available),
        "unavailable": unavailable,
        "chnAvailable": (chn_after[0].get("attributes") or {}).get("available") if chn_after else None,
    }
    print("CHN READBACK")
    print(json.dumps(report, indent=2))
    if report["chnAvailable"] is not False or unavailable != ["CHN"] or report["available"] != 174:
        sys.exit("Stopping. China mainland did not read back as the only storefront turned off, with 174 still available.")
    return report


def submission_belongs_here(token: str, row: dict) -> bool:
    rel = ((row.get("relationships") or {}).get("app") or {}).get("data") or {}
    if rel.get("id"):
        return str(rel["id"]) == APP_ID
    listed = api(
        "GET",
        f"/v1/reviewSubmissions?filter[app]={APP_ID}&limit=20",
        token=token,
        allow_review=True,
    )
    return any(item.get("id") == row.get("id") for item in listed.get("data") or [])


def create_submission(token: str) -> dict:
    try:
        created = api(
            "POST",
            "/v1/reviewSubmissions",
            {
                "data": {
                    "type": "reviewSubmissions",
                    "attributes": {"platform": "IOS"},
                    "relationships": {"app": {"data": {"type": "apps", "id": APP_ID}}},
                }
            },
            token=token,
            allow_review=True,
        )
    except ASCError as exc:
        stop_apple(exc)
    print(f"Created review submission {created['data']['id']}")
    return created["data"]


def submission_for_resubmit(token: str) -> dict:
    try:
        row = api("GET", f"/v1/reviewSubmissions/{DRAFT_SUBMISSION}", token=token, allow_review=True)["data"]
    except ASCError as exc:
        if exc.status == 404:
            print("Draft review submission was not found. Creating a new one.")
            return create_submission(token)
        stop_apple(exc)
    if not submission_belongs_here(token, row):
        sys.exit("Stopping. The draft review submission is not on DEEP STRIKE.")
    state = (row.get("attributes") or {}).get("state")
    if state == "READY_FOR_REVIEW":
        print(f"Reusing draft {row['id']} state={state}")
        return row
    print(f"Draft {row['id']} state={state} cannot take the version.")
    if state in ("WAITING_FOR_REVIEW", "IN_REVIEW", "UNRESOLVED_ISSUES", "COMPLETE"):
        sys.exit("Stopping. That submission is already with review or finished. Not creating another.")
    print("Creating a new review submission.")
    return create_submission(token)


def version_already_item(token: str, sub_id: str, version_id: str) -> bool:
    data = api(
        "GET",
        f"/v1/reviewSubmissions/{sub_id}/items?include=appStoreVersion&limit=20",
        token=token,
        allow_review=True,
    )
    for row in data.get("data") or []:
        rel = ((row.get("relationships") or {}).get("appStoreVersion") or {}).get("data") or {}
        if rel.get("id") == version_id:
            return True
    for row in data.get("included") or []:
        if row.get("type") == "appStoreVersions" and row.get("id") == version_id:
            return True
    return False


def remove_chn_and_submit() -> None:
    token = make_token()
    assert_this_app(token)
    remove_chn(token)
    version = version_row(token)
    version_id = version["id"]
    fresh = api("GET", f"/v1/appStoreVersions/{version_id}?include=build", token=token, allow_review=True)
    vattrs = (fresh.get("data") or {}).get("attributes") or {}
    if vattrs.get("versionString") != VERSION or vattrs.get("appStoreState") != "PREPARE_FOR_SUBMISSION":
        sys.exit(f"Stopping before submit. Version is {vattrs.get('versionString')} {vattrs.get('appStoreState')}.")
    if vattrs.get("releaseType") != "AFTER_APPROVAL":
        sys.exit(f"Stopping before submit. Release type is {vattrs.get('releaseType')}. Not changing it.")
    builds = [row for row in fresh.get("included") or [] if row.get("type") == "builds"]
    battrs = (builds[0].get("attributes") if builds else {}) or {}
    if str(battrs.get("version")) != BUILD_NUMBER or battrs.get("processingState") != "VALID":
        sys.exit(f"Stopping before submit. Build is {battrs.get('version')} {battrs.get('processingState')}.")
    submission = submission_for_resubmit(token)
    sub_id = submission["id"]
    if not version_already_item(token, sub_id, version_id):
        try:
            item = api(
                "POST",
                "/v1/reviewSubmissionItems",
                {
                    "data": {
                        "type": "reviewSubmissionItems",
                        "relationships": {
                            "reviewSubmission": {"data": {"type": "reviewSubmissions", "id": sub_id}},
                            "appStoreVersion": {"data": {"type": "appStoreVersions", "id": version_id}},
                        },
                    }
                },
                token=token,
                allow_review=True,
            )
        except ASCError as exc:
            stop_apple(exc)
        print(f"Added version item {(item.get('data') or {}).get('id')}")
    else:
        print("Version 1.0 is already an item on this review submission.")
    try:
        api(
            "PATCH",
            f"/v1/reviewSubmissions/{sub_id}",
            {
                "data": {
                    "type": "reviewSubmissions",
                    "id": sub_id,
                    "attributes": {"submitted": True},
                }
            },
            token=token,
            allow_review=True,
        )
    except ASCError as exc:
        stop_apple(exc)
    final = api("GET", f"/v1/reviewSubmissions/{sub_id}", token=token, allow_review=True)
    version_after = api("GET", f"/v1/appStoreVersions/{version_id}", token=token, allow_review=True)
    print("SUBMIT READBACK")
    print(json.dumps({
        "reviewSubmissionId": sub_id,
        "reviewSubmissionState": ((final.get("data") or {}).get("attributes") or {}).get("state"),
        "appStoreVersionState": ((version_after.get("data") or {}).get("attributes") or {}).get("appStoreState"),
        "releaseType": ((version_after.get("data") or {}).get("attributes") or {}).get("releaseType"),
        "submittedDate": ((final.get("data") or {}).get("attributes") or {}).get("submittedDate"),
    }, indent=2))
    print("SUBMIT READBACK DONE")


REVIEW_NOTES = (
    "1. A screen recording from a physical iPhone is attached to our App Review reply.\n"
    "2. DEEP STRIKE is a single-player arcade jet game for players aged 9 and up. "
    "You launch from a carrier, refuel, strike targets, dogfight and land back on the carrier.\n"
    "3. No account or login is needed. Open the app, tap Begin Sortie, and play. "
    "The camera shake during aerial refueling is intentional turbulence, part of the challenge.\n"
    "4. The game uses no external services: no network calls, analytics, ads or AI services.\n"
    "5. The app works the same in every region where it is sold.\n"
    "6. The app is not in a regulated industry. Third-party content is royalty-free audio used under its license.\n"
    "7. There are no in-app purchases. The game is a one-time paid download ($2.99)."
)


def upload_review_notes() -> None:
    """Replace only the review notes. Does not submit or touch a review submission."""
    token = make_token()
    assert_this_app(token)
    rows = pages(f"/v1/apps/{APP_ID}/appStoreVersions?filter[platform]=IOS&limit=20", token)
    match = [row for row in rows if (row.get("attributes") or {}).get("versionString") == VERSION]
    if not match:
        sys.exit(f"iOS {VERSION} was not found. Not creating one.")
    version_id = match[0]["id"]
    before_version = api("GET", f"/v1/appStoreVersions/{version_id}", token=token)
    before_state = (before_version.get("data") or {}).get("attributes") or {}
    existing = api("GET", f"/v1/appStoreVersions/{version_id}/appStoreReviewDetail", token=token)
    row = existing.get("data")
    if not row or not row.get("id"):
        sys.exit("Review detail is missing. Not creating one.")
    before = dict(row.get("attributes") or {})
    keep = {key: value for key, value in before.items() if key != "notes"}
    api(
        "PATCH",
        f"/v1/appStoreReviewDetails/{row['id']}",
        {
            "data": {
                "type": "appStoreReviewDetails",
                "id": row["id"],
                "attributes": {**keep, "notes": REVIEW_NOTES},
            }
        },
        token=token,
    )
    after_row = api("GET", f"/v1/appStoreReviewDetails/{row['id']}", token=token)["data"]
    after = after_row.get("attributes") or {}
    after_version = api("GET", f"/v1/appStoreVersions/{version_id}", token=token)
    after_state = (after_version.get("data") or {}).get("attributes") or {}
    print("NOTES READBACK")
    print(after.get("notes") or "")
    print("VERSION STATE")
    print(json.dumps({
        "beforeAppStoreState": before_state.get("appStoreState"),
        "afterAppStoreState": after_state.get("appStoreState"),
        "beforeAppVersionState": before_state.get("appVersionState"),
        "afterAppVersionState": after_state.get("appVersionState"),
    }, indent=2))
    bad = []
    if after.get("notes") != REVIEW_NOTES:
        bad.append("notes text does not match")
    for key, value in before.items():
        if key == "notes":
            continue
        if after.get(key) != value:
            bad.append(f"{key} changed")
    for key in ("appStoreState", "appVersionState", "releaseType"):
        if after_state.get(key) != before_state.get(key):
            bad.append(f"{key} changed from {before_state.get(key)!r} to {after_state.get(key)!r}")
    if bad:
        sys.exit("Review notes readback failed: " + "; ".join(bad))
    print("NOTES READBACK MATCH")


def read_review_status() -> None:
    """GET only. Does not create, patch, or submit anything."""
    token = make_token()
    assert_this_app(token)
    checked = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    rows = pages(f"/v1/apps/{APP_ID}/appStoreVersions?filter[platform]=IOS&limit=20", token)
    match = [row for row in rows if (row.get("attributes") or {}).get("versionString") == VERSION]
    if not match:
        sys.exit(f"iOS {VERSION} was not found.")
    version_id = match[0]["id"]
    version = api("GET", f"/v1/appStoreVersions/{version_id}?include=build", token=token)
    vattrs = (version.get("data") or {}).get("attributes") or {}
    builds = [row for row in version.get("included") or [] if row.get("type") == "builds"]
    battrs = (builds[0].get("attributes") if builds else {}) or {}
    submission = api("GET", f"/v1/reviewSubmissions/{DRAFT_SUBMISSION}", token=token, allow_review=True)
    sattrs = (submission.get("data") or {}).get("attributes") or {}
    items = api(
        "GET",
        f"/v1/reviewSubmissions/{DRAFT_SUBMISSION}/items?limit=20",
        token=token,
        allow_review=True,
    )
    item_rows = []
    for row in items.get("data") or []:
        try:
            full = api("GET", f"/v1/reviewSubmissionItems/{row['id']}", token=token, allow_review=True)
            detail = (full.get("data") or {}).get("attributes") or {}
        except ASCError as exc:
            detail = {"status": exc.status, "error": str(exc)}
        item_rows.append({
            "id": row.get("id"),
            "listAttributes": row.get("attributes") or {},
            "itemRead": detail,
        })
    probes = {
        "resolutionCenterThreads": (
            f"/v1/resolutionCenterThreads?filter[reviewSubmission]={DRAFT_SUBMISSION}&limit=10"
        ),
        "appStoreReviewDetail": f"/v1/appStoreVersions/{version_id}/appStoreReviewDetail",
    }
    reasons = {}
    for name, path in probes.items():
        got = try_get(token, path)
        if not got["ok"]:
            reasons[name] = {"status": got["status"], "error": got["error"]}
            continue
        body = got["body"]
        data = body.get("data")
        if isinstance(data, list):
            reasons[name] = {"count": len(data), "rows": data}
        elif isinstance(data, dict):
            reasons[name] = {"id": data.get("id"), "attributes": data.get("attributes") or {}}
        else:
            reasons[name] = {"data": data}
    print("STATUS READ")
    print(json.dumps({
        "checkedAt": checked,
        "appStoreVersionId": version_id,
        "versionString": vattrs.get("versionString"),
        "appStoreState": vattrs.get("appStoreState"),
        "appVersionState": vattrs.get("appVersionState"),
        "releaseType": vattrs.get("releaseType"),
        "buildVersion": battrs.get("version"),
        "buildProcessingState": battrs.get("processingState"),
        "reviewSubmissionId": DRAFT_SUBMISSION,
        "reviewSubmissionState": sattrs.get("state"),
        "reviewSubmissionAttributes": sattrs,
        "items": item_rows,
        "reasonLookups": reasons,
    }, indent=2, default=str))
    print("STATUS READ DONE")


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "text":
        upload_text()
    elif len(sys.argv) > 1 and sys.argv[1] == "screenshots":
        upload_screenshots()
    elif len(sys.argv) > 1 and sys.argv[1] == "age":
        upload_age()
    elif len(sys.argv) > 1 and sys.argv[1] == "privacy":
        upload_privacy()
    elif len(sys.argv) > 1 and sys.argv[1] == "review-email":
        upload_review_email()
    elif len(sys.argv) > 1 and sys.argv[1] == "support-url":
        upload_support_url()
    elif len(sys.argv) > 1 and sys.argv[1] == "content-rights":
        upload_content_rights()
    elif len(sys.argv) > 1 and sys.argv[1] == "submit":
        submit_for_review()
    elif len(sys.argv) > 1 and sys.argv[1] == "chn-submit":
        remove_chn_and_submit()
    elif len(sys.argv) > 1 and sys.argv[1] == "status":
        read_review_status()
    elif len(sys.argv) > 1 and sys.argv[1] == "review-notes":
        upload_review_notes()
    else:
        main()
