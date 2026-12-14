"""Synthetic Heat Shield development fixture; no historical observations used."""
from pathlib import Path
import csv, math, calendar, random, statistics as st
from datetime import date
from collections import defaultdict

OUT=Path(__file__).resolve().parent
rng=random.Random(20261208)
# Illustrative seasonal assumptions, not climatological normals. Values are intentionally approximate.
# city, state, lat, lon, region, mean-temperature offset, annual-rain scale, baseline NDVI, baseline NDBI, pollution scale
cities=[
('Thane','Maharashtra',19.2183,72.9781,'west_coast',0,1.15,.37,.25,1.0),
('Mumbai','Maharashtra',19.0760,72.8777,'west_coast',.3,1,.28,.36,1.15),
('Delhi','Delhi',28.6139,77.2090,'north',0,.85,.25,.39,2.4),
('Pune','Maharashtra',18.5204,73.8567,'interior',0,.85,.34,.24,.85),
('Ahmedabad','Gujarat',23.0225,72.5714,'dry',0,1,.25,.32,1.3),
('Surat','Gujarat',21.1702,72.8311,'west_coast',.5,.55,.32,.30,1.15),
('Nagpur','Maharashtra',21.1458,79.0882,'interior',2,1.2,.35,.25,1.05),
('Bengaluru','Karnataka',12.9716,77.5946,'plateau',0,1,.39,.26,.75),
('Chennai','Tamil Nadu',13.0827,80.2707,'east_coast',0,1,.28,.33,1.0),
('Hyderabad','Telangana',17.3850,78.4867,'interior',1,1,.32,.31,1.0),
('Kolkata','West Bengal',22.5726,88.3639,'east_humid',0,1,.32,.35,1.4),
('Jaipur','Rajasthan',26.9124,75.7873,'dry',-1,.75,.21,.34,1.4),
('Lucknow','Uttar Pradesh',26.8467,80.9462,'north',.5,1,.34,.27,1.6),
('Patna','Bihar',25.5941,85.1376,'north',1,1.25,.35,.25,1.8),
('Bhopal','Madhya Pradesh',23.2599,77.4126,'interior',-.5,1.15,.43,.20,.9),
('Indore','Madhya Pradesh',22.7196,75.8577,'interior',-.5,.95,.33,.28,1.0),
('Bhubaneswar','Odisha',20.2961,85.8245,'east_humid',.5,1,.45,.20,.85),
('Guwahati','Assam',26.1445,91.7362,'east_humid',-3,1.2,.52,.14,.9),
('Kochi','Kerala',9.9312,76.2673,'west_coast',1,1.3,.51,.12,.65),
('Chandigarh','Chandigarh',30.7333,76.7794,'north',-1,1.1,.39,.23,1.2)]
# monthly temperature, rain, relative humidity, average daily temperature range
profiles={
'west_coast':([25,26,28,30,31,29,27,27,28,29,28,26],[1,1,2,5,35,490,780,510,310,85,15,4],[58,56,60,65,72,83,87,87,83,74,64,60],7),
'north':([14,18,23,30,34,34,30,29,29,26,21,15],[18,18,16,12,24,75,205,210,110,16,4,8],[68,58,46,34,35,49,75,80,70,55,61,68],12),
'interior':([21,24,28,32,34,29,26,25,26,27,24,21],[5,4,8,12,25,150,250,200,150,55,12,5],[48,43,34,30,35,65,80,83,76,61,49,48],11),
'dry':([20,23,28,33,36,34,30,29,30,29,25,21],[3,2,4,5,10,85,250,190,100,12,3,2],[44,39,34,28,30,47,72,76,62,40,43,45],13),
'plateau':([22,24,27,29,28,25,24,24,25,25,23,22],[3,6,12,43,100,105,110,140,175,155,50,12],[53,48,43,48,58,72,78,79,77,75,69,61],10),
'east_coast':([25,26,28,31,33,33,31,30,30,29,27,25],[25,10,8,15,45,55,95,120,130,260,320,150],[73,72,71,69,65,62,68,72,76,80,83,79],8),
'east_humid':([20,23,27,30,31,30,29,29,29,27,24,21],[15,25,45,75,150,255,330,300,235,125,25,8],[67,62,61,67,74,82,85,85,83,78,70,67],9)}

def clamp(x,a,b): return min(b,max(a,x))
def avg(rows,k): return st.mean(r[k] for r in rows)
def rounded(row): return {k:round(v,4 if k in ('latitude','longitude') else 3 if k in ('ndvi','ndbi','ndwi') else 2) if isinstance(v,float) else v for k,v in row.items()}
def write(name,rows):
    with (OUT/name).open('w',newline='',encoding='utf-8') as f:
        w=csv.DictWriter(f,fieldnames=list(rows[0])); w.writeheader();w.writerows(rounded(r) for r in rows)

monthly=[]; daily=[]
for city,state,lat,lon,region,offset,rain_scale,veg,built,poll in cities:
    tprof,rprof,hprof,span=profiles[region]
    loc=dict(city_id=city.lower(),city=city,state=state,country='India',latitude=lat,longitude=lon)
    for y in range(2021,2026):
        annual_anomaly=rng.gauss(0,.55)
        for m in range(1,13):
            i=m-1;n=calendar.monthrange(y,m)[1]; t0=tprof[i]+offset+annual_anomaly+rng.gauss(0,.65)
            rain_target=rprof[i]*rain_scale*rng.lognormvariate(-.06,.32)
            wetprob=clamp(.025+rain_target/1000,.025,.83)
            rain=[rng.gammavariate(1.1,1) if rng.random()<wetprob else 0 for _ in range(n)]
            if not sum(rain): rain[rng.randrange(n)]=1
            rain=[round(x*rain_target/sum(rain),2) for x in rain]
            rows=[]; noise=0
            for d,p in enumerate(rain,1):
                noise=.6*noise+rng.gauss(0,1.35)
                t=t0+noise-min(p/25,2); spread=clamp(span+rng.gauss(0,1.6)-min(p/12,4),4,19)
                rh=clamp(hprof[i]+rng.gauss(0,6)+min(p/2,12)-noise*1.2,15,98)
                clouds=clamp(22+(hprof[i]-45)*.9+min(p*1.5,35)+rng.gauss(0,15),0,100)
                wind=clamp(8+(.07*rain_target/n)+rng.gauss(0,3),.5,35)
                solar=clamp((23+4*math.cos(2*math.pi*(m-5)/12))*(1-.65*clouds/100)+rng.gauss(0,1.4),1,30)
                pm25=clamp((34+22*(1+math.cos(2*math.pi*(m-1)/12))/2)*poll*(1-.45*clouds/100)*math.exp(rng.gauss(0,.25))/(1+p/35),3,350)
                pm10=pm25*rng.uniform(1.35,2.3)
                row={**loc,'date':date(y,m,d).isoformat(),'year':y,'month':m,'air_temp_mean_c':round(t,2),'air_temp_min_c':round(t-spread/2,2),'air_temp_max_c':round(t+spread/2,2),'humidity_pct':round(rh,2),'rainfall_mm':p,'wind_speed_kmh':round(wind,2),'cloud_cover_pct':round(clouds,2),'solar_radiation_mj_m2_day':round(solar,2),'pm25_ug_m3':round(pm25,2),'pm10_ug_m3':round(pm10,2),'data_status':'SYNTHETIC','source':'HeatShield synthetic generator v1'}
                rows.append(row);daily.append(row)
            # Monthly vegetation and built-up proxies, correlated with seasonal moisture and illustrative urban density.
            recent_rain=(rprof[i]+rprof[(i-1)%12]*.65)*rain_scale
            ndvi=clamp(veg+.13*math.tanh((recent_rain-100)/220)+rng.gauss(0,.025),.06,.85)
            ndbi=clamp(built+.004*(y-2021)-.22*(ndvi-veg)+rng.gauss(0,.017),-.35,.75)
            ndwi=clamp(-.20+.16*math.tanh(recent_rain/300)-.12*ndbi+rng.gauss(0,.025),-.7,.45)
            lst_day=avg(rows,'air_temp_max_c')+3+10*ndbi-6*ndvi+avg(rows,'solar_radiation_mj_m2_day')*.22+rng.gauss(0,1)
            lst_night=avg(rows,'air_temp_min_c')+1.5+3*ndbi-2*ndvi+rng.gauss(0,.6)
            monthly.append({**loc,'year':y,'month':m,'month_start':date(y,m,1).isoformat(),'days_in_month':n,'air_temp_mean_c':avg(rows,'air_temp_mean_c'),'air_temp_min_mean_c':avg(rows,'air_temp_min_c'),'air_temp_max_mean_c':avg(rows,'air_temp_max_c'),'air_temp_peak_c':max(r['air_temp_max_c'] for r in rows),'humidity_mean_pct':avg(rows,'humidity_pct'),'rainfall_total_mm':sum(r['rainfall_mm'] for r in rows),'wind_speed_mean_kmh':avg(rows,'wind_speed_kmh'),'cloud_cover_mean_pct':avg(rows,'cloud_cover_pct'),'solar_radiation_mean_mj_m2_day':avg(rows,'solar_radiation_mj_m2_day'),'lst_day_mean_c':lst_day,'lst_night_mean_c':lst_night,'ndvi':ndvi,'ndbi':ndbi,'ndwi':ndwi,'pm25_mean_ug_m3':avg(rows,'pm25_ug_m3'),'pm10_mean_ug_m3':avg(rows,'pm10_ug_m3'),'data_status':'SYNTHETIC','source':'HeatShield synthetic generator v1'})
write('Weather Data.csv',monthly);write('weather_daily.csv',daily)
assert len(monthly)==1200 and len(daily)==36520
assert len({(r['city_id'],r['year'],r['month']) for r in monthly})==1200
assert len({(r['city_id'],r['date']) for r in daily})==36520
assert all(-1<=r[k]<=1 for r in monthly for k in ('ndvi','ndbi','ndwi'))
assert all(r['air_temp_min_c']<=r['air_temp_mean_c']<=r['air_temp_max_c'] and 0<=r['humidity_pct']<=100 and r['rainfall_mm']>=0 for r in daily)
print('Verified',len(monthly),'monthly;',len(daily),'daily records')
