[out:json][timeout:120][maxsize:400000000];
(
  way["building"](41.8725,-87.6450,41.8965,-87.6085); relation["building"](41.8725,-87.6450,41.8965,-87.6085); way["building:part"](41.8725,-87.6450,41.8965,-87.6085); relation["building:part"](41.8725,-87.6450,41.8965,-87.6085);
  way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service|pedestrian|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link)$"](41.8725,-87.6450,41.8965,-87.6085);
  way["footway"="crossing"](41.8725,-87.6450,41.8965,-87.6085);
  way["railway"~"^(subway|light_rail|rail|platform)$"](41.8725,-87.6450,41.8965,-87.6085); node["railway"~"^(station|stop)$"](41.8725,-87.6450,41.8965,-87.6085);
  way["natural"~"^(water|beach)$"](41.8725,-87.6450,41.8965,-87.6085); relation["natural"="water"](41.8725,-87.6450,41.8965,-87.6085); way["waterway"](41.8725,-87.6450,41.8965,-87.6085);
  way["leisure"~"^(park|garden|pitch|marina|playground)$"](41.8725,-87.6450,41.8965,-87.6085); relation["leisure"~"^(park|garden)$"](41.8725,-87.6450,41.8965,-87.6085); way["landuse"~"^(grass|flowerbed|railway)$"](41.8725,-87.6450,41.8965,-87.6085);
  node["natural"="tree"](41.8725,-87.6450,41.8965,-87.6085); node["highway"~"^(traffic_signals|crossing|bus_stop|street_lamp)$"](41.8725,-87.6450,41.8965,-87.6085);
  way["man_made"~"^(bridge|pier|breakwater)$"](41.8725,-87.6450,41.8965,-87.6085); node["tourism"="artwork"](41.8725,-87.6450,41.8965,-87.6085); way["tourism"="artwork"](41.8725,-87.6450,41.8965,-87.6085); node["amenity"="fountain"](41.8725,-87.6450,41.8965,-87.6085); way["amenity"="fountain"](41.8725,-87.6450,41.8965,-87.6085);
  way["building"]["height"~"^([5-9][0-9]|[1-9][0-9][0-9])"](41.8550,-87.6650,41.9150,-87.6000); way["building:part"]["height"~"^([5-9][0-9]|[1-9][0-9][0-9])"](41.8550,-87.6650,41.9150,-87.6000); way["building"]["building:levels"~"^(1[5-9]|[2-9][0-9]|1[0-9][0-9])$"](41.8550,-87.6650,41.9150,-87.6000); relation["building"]["height"~"^([5-9][0-9]|[1-9][0-9][0-9])"](41.8550,-87.6650,41.9150,-87.6000);
  way["natural"="coastline"](41.8550,-87.6650,41.9150,-87.6000); relation["natural"="water"]["name"~"Michigan|Chicago River"](41.8550,-87.6650,41.9150,-87.6000);
);
out geom;
