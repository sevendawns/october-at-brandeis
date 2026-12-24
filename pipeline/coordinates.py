"""Survey coordinates and solar conventions used by the campus. Print a round-trip check."""

import datetime
import json
import math
from zoneinfo import ZoneInfo

import numpy as np
import pyproj as pj
from astral import Observer
from astral.sun import azimuth, elevation

lon, lat = -71.260425, 42.368454
from functools import lru_cache


@lru_cache(maxsize=32)
def conv(src, dest=26919):
    return pj.Transformer.from_crs(src, dest, always_xy=True).transform


ox, oy = conv(4326)(lon, lat)
oz = 50.0


def local(x, y, srid=2249):
    X, Y = conv(srid)(x, y)
    return np.asarray(X) - ox, np.asarray(Y) - oy


def globalxy(x, y, srid=4326):
    return conv(26919, srid)(np.asarray(x) + ox, np.asarray(y) + oy)


def utcparams():
    tz = ZoneInfo("America/New_York")
    date = datetime.datetime(2016, 10, 24, 16, 0, tzinfo=tz)
    ob = Observer(lat, lon, 54)
    az = azimuth(ob, date)
    alt = elevation(ob, date)
    convg = pj.Proj(26919).get_factors(lon, lat).meridian_convergence
    a, h = map(math.radians, (az - convg, alt))
    sun = [math.cos(h) * math.sin(a), math.cos(h) * math.cos(a), math.sin(h)]
    return dict(
        geographic=[lon, lat],
        projection="EPSG:26919 NAD83 / UTM zone 19N",
        origin=[ox, oy, oz],
        units="m",
        axes=["east_grid", "north_grid", "up"],
        web=["east_grid", "up", "-north_grid"],
        vertical="NAVD88 (DEM control)",
        date=date.isoformat(),
        utc=date.astimezone(datetime.timezone.utc).isoformat(),
        timezone="America/New_York",
        azimuthTrue=az,
        altitudeApparent=alt,
        meridianConvergence=convg,
        azimuthGrid=az - convg,
        sunENU=sun,
        sunWeb=[sun[0], sun[2], -sun[1]],
    )


if __name__ == "__main__":
    j = utcparams()
    src = np.array(
        [
            [-835.0, 215.0],
            [-520.0, -420.0],
            [15.0, -370.0],
            [205.0, 220.0],
            [0.0, 0.0],
            [-180.0, 353.0],
            [405.0, -87.0],
        ]
    )
    j["roundtripMaxM"] = {}
    for code in (4326, 2249, 3857, 26986, 32619):
        test = np.array(local(*globalxy(*src.T, code), code)).T
        err = float(np.linalg.norm(src - test, axis=1).max())
        assert err < 0.002
        j["roundtripMaxM"][code] = err
    t = json.dumps(j, indent=2)
    print(t)
